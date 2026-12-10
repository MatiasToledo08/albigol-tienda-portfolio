const multer = require('multer');
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { GoogleGenAI } = require('@google/genai');

// Modelos
const Usuario = require('./models/Usuario');
const Orden = require('./models/Orden');
const Camiseta = require('./models/Camiseta');
const ConfiguracionCatalogo = require('./models/ConfiguracionCatalogo');
const Carrito = require('./models/Carrito');
const Cupon = require('./models/Cupon');
const MovimientoStock = require('./models/MovimientoStock');
const Notificacion = require('./models/Notificacion');
const ConfiguracionEnvio = require('./models/ConfiguracionEnvio');
const Proveedor = require('./models/Proveedor');
const CompraProveedor = require('./models/CompraProveedor');

// Middlewares y Servicios
const authMiddleware = require('./middleware/authMiddleware');
const adminMiddleware = require('./middleware/adminMiddleware');
const authRoutes = require('./routes/auth');
const cuponRoutes = require("./routes/cupones");
const pagosRoutes = require('./routes/pagos');
const postventaRoutes = require('./routes/postventa');
const transporter = require("./emailService");
const { crearEmailActualizacionEntrega } = require('./services/emailPlantillas');
const admin = require('./config/firebaseAdmin');
const { calcularPrecioPersonalizado, PRECIOS_PERSONALIZACION_DEFAULT } = require('./services/pricing');
const crearLimitador = require('./middleware/rateLimit');
const { normalizarCodigoPostal, normalizarDireccionEnvio, cotizarEnvio } = require('./services/envios');
const { GRIDFS_BUCKET_NAME, obtenerBucketGridFS, crearAlmacenamientoGridFS } = require('./services/gridfsStorage');
const { notificarCambioEstadoPedido } = require('./services/notificaciones');
const { buscarCodigosPostales, buscarLocalidadesPorCodigoPostal } = require('./services/catalogoCodigosPostales');
const { asegurarCatalogoDemo } = require('./scripts/seedDemoCatalog');
const {
  crearMovimientosDeCambio,
  eliminarMovimientos,
  insertarMovimientos,
} = require('./services/movimientosStock');

// 1. Inicializar app primero
const app = express();
const limitarAcceso = crearLimitador({ ventanaMs: 15 * 60 * 1000, maxSolicitudes: 12 });
const limitarRecuperacion = crearLimitador({ ventanaMs: 15 * 60 * 1000, maxSolicitudes: 5 });
const limitarChat = crearLimitador({ ventanaMs: 10 * 60 * 1000, maxSolicitudes: 20 });
const limitarCupon = crearLimitador({ ventanaMs: 5 * 60 * 1000, maxSolicitudes: 30 });
const limitarContacto = crearLimitador({ ventanaMs: 15 * 60 * 1000, maxSolicitudes: 8 });

// Limitar los orígenes web y el tamaño de las solicitudes. Las apps nativas
// normalmente no envían Origin, por eso se permite el acceso sin ese header.
const allowedOrigins = new Set(
  (process.env.ALLOWED_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
);
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error('Origen no permitido por CORS'));
  },
}));
app.use(express.json({ limit: '8mb' }));
app.use(express.urlencoded({ limit: '1mb', extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), {
  dotfiles: 'deny',
  index: false,
  fallthrough: false,
}));

app.get('/media/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ mensaje: 'Imagen no encontrada.' });
    }
    const id = new mongoose.Types.ObjectId(req.params.id);
    const archivo = await mongoose.connection.db
      .collection(`${GRIDFS_BUCKET_NAME}.files`)
      .findOne({ _id: id });
    if (!archivo) return res.status(404).json({ mensaje: 'Imagen no encontrada.' });

    const tipoContenido = String(archivo.metadata?.contentType || '');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(tipoContenido)) {
      return res.status(415).json({ mensaje: 'El archivo solicitado no es una imagen permitida.' });
    }
    res.set({
      'Content-Type': tipoContenido,
      'Content-Length': String(archivo.length),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    });
    const descarga = obtenerBucketGridFS(mongoose).openDownloadStream(id);
    descarga.once('error', (error) => {
      if (res.headersSent) return res.destroy(error);
      if (error.code === 'ENOENT') return res.status(404).json({ mensaje: 'Imagen no encontrada.' });
      return next(error);
    });
    descarga.pipe(res);
  } catch (error) {
    next(error);
  }
});

// Las nuevas fotos van a GridFS dentro de MongoDB; /uploads sigue sirviendo archivos antiguos.
const storage = crearAlmacenamientoGridFS(mongoose);
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    cb(allowedTypes.has(file.mimetype) ? null : new Error('Solo se permiten imágenes JPG, PNG o WebP'), allowedTypes.has(file.mimetype));
  },
});
const uploadImagenesCamiseta = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 8 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    cb(allowedTypes.has(file.mimetype) ? null : new Error('Solo se permiten imágenes JPG, PNG o WebP'), allowedTypes.has(file.mimetype));
  },
});

const tiposCamisetaBase = ['titular', 'suplente', 'arquero', 'otra'];
const categoriasColeccionBase = ['retro', 'manga-larga', 'edicion-especial'];
const categoriasProductoBase = ['camiseta-futbol', 'botines', 'medias', 'pantalones', 'indumentaria', 'accesorios', 'equipamiento', 'otros'];
const unirOpcionesCatalogo = (...listas) => [...new Map(
  listas.flat().map((opcion) => String(opcion || '').trim().replace(/\s+/g, ' ')).filter(Boolean)
    .map((opcion) => [opcion.toLocaleLowerCase('es'), opcion])
).values()];
const nombresTipoCamiseta = {
  titular: 'Camiseta titular',
  suplente: 'Camiseta suplente',
  arquero: 'Camiseta de arquero',
};

function normalizarDatosProveedor(body = {}) {
  const nombre = String(body.nombre || '').trim().replace(/\s+/g, ' ').slice(0, 120);
  const email = String(body.email || '').trim().toLowerCase().slice(0, 160);
  const limpiarLista = (valor) => [...new Map(normalizarLista(valor)
    .map((elemento) => elemento.replace(/\s+/g, ' ').slice(0, 80))
    .filter(Boolean)
    .map((elemento) => [elemento.toLocaleLowerCase('es'), elemento])).values()].slice(0, 30);
  const cuit = String(body.cuit || '').replace(/\D/g, '').slice(0, 11);
  const plazoEntregaDias = body.plazoEntregaDias === '' || body.plazoEntregaDias === undefined ? 0 : Number(body.plazoEntregaDias);
  const montoMinimoCompra = body.montoMinimoCompra === '' || body.montoMinimoCompra === undefined ? 0 : Number(body.montoMinimoCompra);
  return {
    codigo: String(body.codigo || '').trim().replace(/\s+/g, '-').toUpperCase().slice(0, 32),
    nombre,
    razonSocial: String(body.razonSocial || '').trim().replace(/\s+/g, ' ').slice(0, 160),
    cuit: cuit || undefined,
    contacto: String(body.contacto || '').trim().replace(/\s+/g, ' ').slice(0, 120),
    cargoContacto: String(body.cargoContacto || '').trim().replace(/\s+/g, ' ').slice(0, 100),
    email,
    telefono: String(body.telefono || '').trim().slice(0, 40),
    whatsapp: String(body.whatsapp || '').trim().slice(0, 40),
    sitioWeb: String(body.sitioWeb || '').trim().slice(0, 240),
    direccion: String(body.direccion || '').trim().replace(/\s+/g, ' ').slice(0, 240),
    localidad: String(body.localidad || '').trim().replace(/\s+/g, ' ').slice(0, 120),
    provincia: String(body.provincia || '').trim().replace(/\s+/g, ' ').slice(0, 120),
    codigoPostal: String(body.codigoPostal || '').trim().slice(0, 20),
    pais: String(body.pais || 'Argentina').trim().replace(/\s+/g, ' ').slice(0, 80),
    rubros: limpiarLista(body.rubros),
    marcas: limpiarLista(body.marcas),
    condicionesPago: String(body.condicionesPago || '').trim().replace(/\s+/g, ' ').slice(0, 240),
    plazoEntregaDias,
    montoMinimoCompra,
    moneda: ['ARS', 'USD'].includes(String(body.moneda || '').toUpperCase()) ? String(body.moneda).toUpperCase() : 'ARS',
    notas: String(body.notas || '').trim().slice(0, 1000),
    activo: body.activo !== false,
  };
}

function escaparRegex(valor) {
  return String(valor).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizarLista(valor) {
  if (Array.isArray(valor)) return valor.map((item) => String(item).trim()).filter(Boolean);
  if (typeof valor !== 'string' || !valor.trim()) return [];
  try {
    const parseado = JSON.parse(valor);
    if (Array.isArray(parseado)) return parseado.map((item) => String(item).trim()).filter(Boolean);
  } catch {
    // Compatibilidad con clientes anteriores que enviaban valores separados por comas.
  }
  return valor.split(',').map((item) => item.trim()).filter(Boolean);
}

function normalizarStockPorTalle(valor) {
  if (typeof valor === 'string') {
    try { valor = JSON.parse(valor); } catch { return null; }
  }
  if (!Array.isArray(valor)) return null;
  return valor.map((fila) => ({
    talle: String(fila?.talle || '').trim().toUpperCase(),
    color: String(fila?.color || '').trim().replace(/\s+/g, ' ').slice(0, 40),
    sku: String(fila?.sku || '').trim().replace(/\s+/g, '-').slice(0, 80),
    stock: Number(fila?.stock),
  }));
}

function normalizarColores(valor) {
  return [...new Map(normalizarLista(valor)
    .map((color) => color.replace(/\s+/g, ' ').slice(0, 40))
    .filter(Boolean)
    .map((color) => [color.toLocaleLowerCase('es'), color])).values()].slice(0, 24);
}

function claveStockVariante(talle, color = '') {
  return `${String(talle || '').trim().toUpperCase()}\u0000${String(color || '').trim().toLocaleLowerCase('es')}`;
}

function skuVarianteAutomatico(productoId, talle, color = '') {
  const slug = (valor) => String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 18);
  const identificador = String(productoId || '').replace(/[^a-f0-9]/gi, '').slice(-8).toUpperCase();
  return `P-${identificador}-${slug(color) || 'UNICO'}-${slug(talle) || 'UNICO'}`.slice(0, 80);
}

function stockDisponibleParaTalle(producto, talle = '', color = '') {
  const variantes = Array.isArray(producto.stockPorTalle) ? producto.stockPorTalle : [];
  if (!variantes.length) return Number(producto.stock || 0);
  const clave = claveStockVariante(talle, color);
  const variante = variantes.find((fila) => claveStockVariante(fila.talle, fila.color || '') === clave);
  return Number(variante?.stock || 0);
}

function skuParaVariante(producto, talle = '', color = '') {
  const clave = claveStockVariante(talle, color);
  const variante = (producto.stockPorTalle || []).find((fila) => claveStockVariante(fila.talle, fila.color || '') === clave);
  return variante?.sku || skuVarianteAutomatico(producto._id, talle, color);
}

function variantesStockValidas(filas, talles, colores) {
  if (!filas?.length) return true;
  const combinacionesEsperadas = (talles || []).length * ((colores || []).length || 1);
  const claves = filas.map((fila) => claveStockVariante(fila.talle, fila.color));
  const skus = filas.map((fila) => String(fila.sku || '').toLocaleLowerCase('es'));
  return filas.length === combinacionesEsperadas
    && filas.every((fila) => fila.talle && (talles || []).includes(fila.talle)
      && Number.isInteger(fila.stock) && fila.stock >= 0
      && (!colores.length ? !fila.color : colores.some((color) => color.toLocaleLowerCase('es') === fila.color.toLocaleLowerCase('es')))
      && fila.sku && fila.sku.length <= 80)
    && new Set(claves).size === claves.length
    && new Set(skus).size === skus.length;
}

function normalizarCategorias(valor) {
  const categorias = normalizarLista(valor)
    .map((categoria) => categoria.replace(/\s+/g, ' ').slice(0, 80))
    .filter(Boolean);
  return [...new Map(categorias.map((categoria) => [categoria.toLocaleLowerCase('es'), categoria])).values()].slice(0, 20);
}

function normalizarBooleano(valor) {
  return valor === true || valor === 'true' || valor === '1' || valor === 'on';
}

function urlImagenSubida(archivo) {
  const apiUrl = (process.env.PUBLIC_API_URL || process.env.BACKEND_PUBLIC_URL || 'http://localhost:3001').replace(/\/$/, '');
  return `${apiUrl}/media/${archivo.id.toString()}`;
}

function obtenerImagenesDelFormulario(req, camisetaActual = null) {
  const body = req.body || {};
  const archivos = (req.files || []).map(urlImagenSubida);
  const listaIndicada = body.imagenesExistentes !== undefined || body.imagenes !== undefined;
  let existentes;

  if (listaIndicada) {
    existentes = normalizarLista(body.imagenesExistentes ?? body.imagenes);
  } else if (body.imagen !== undefined) {
    existentes = normalizarLista(body.imagen);
  } else {
    existentes = camisetaActual
      ? normalizarLista([camisetaActual.imagen, ...(camisetaActual.imagenes || [])])
      : [];
  }

  const imagenes = [...new Set([...existentes, ...archivos])];
  const portadaExistente = String(body.imagenPrincipalExistente || '');
  const indicePortadaNueva = Number.parseInt(body.imagenPrincipalNueva, 10);
  const portadaNueva = Number.isInteger(indicePortadaNueva) && indicePortadaNueva >= 0
    ? archivos[indicePortadaNueva]
    : '';
  const portada = imagenes.includes(portadaExistente)
    ? portadaExistente
    : (portadaNueva || (body.imagen && imagenes.includes(String(body.imagen)) ? String(body.imagen) : imagenes[0] || ''));

  return { imagenes, portada };
}

async function borrarSubidasFallidas(archivos = []) {
  await Promise.all(archivos.map(async (archivo) => {
    if (!archivo.id) return;
    try { await obtenerBucketGridFS(mongoose).delete(archivo.id); } catch { /* limpieza secundaria */ }
  }));
}

// 3. Montar rutas
app.use('/api/pagos', pagosRoutes);
app.use('/api/auth', authRoutes);
app.use('/postventa', postventaRoutes);
app.use("/cupones", cuponRoutes);

// Conexión a MongoDB y preparación opcional del catálogo de demostración.
let baseDeDatosLista = false;
mongoose.connect(process.env.MONGO_URI)
  .then(async () => {
    console.log("🟢 Conectado a MongoDB");
    if (process.env.SEED_DEMO_CATALOG === 'true') await asegurarCatalogoDemo();
    baseDeDatosLista = true;
  })
  .catch((error) => {
    console.error("🔴 Error al conectar o preparar MongoDB", error);
  });

// Middleware para verificar Admin
function esAdmin(req, res, next) {
  return adminMiddleware(req, res, next);
}

// 🧪 Ruta de prueba
app.get('/', (req, res) => {
  res.send('API funcionando 🚀');
});

app.get('/health', (req, res) => {
  const listo = mongoose.connection.readyState === 1 && baseDeDatosLista;
  res.status(listo ? 200 : 503).json({
    estado: listo ? 'ok' : 'sin_base_de_datos',
  });
});

app.get('/envios/cotizar', async (req, res) => {
  try {
    const codigoPostal = normalizarCodigoPostal(req.query.codigoPostal);
    if (!/^[A-Z0-9]{4,8}$/.test(codigoPostal)) {
      return res.status(400).json({ mensaje: 'Ingresá un código postal argentino válido.' });
    }
    const tarifa = await cotizarEnvio(codigoPostal);
    if (!tarifa) return res.status(404).json({ mensaje: 'Todavía no tenemos una tarifa configurada para ese código postal.' });
    res.json(tarifa);
  } catch (error) {
    console.error('Error al cotizar el envío:', error);
    res.status(500).json({ mensaje: 'No se pudo calcular el envío.' });
  }
});

app.get('/envios/tarifas', authMiddleware, esAdmin, async (req, res) => {
  try {
    const configuracion = await ConfiguracionEnvio.findOne({ clave: 'envios' }).lean();
    res.json({ tarifas: configuracion?.tarifas || [], costoGeneral: configuracion?.costoGeneral ?? null });
  } catch (error) {
    console.error('Error al cargar las tarifas de envío:', error);
    res.status(500).json({ mensaje: 'No se pudieron cargar las tarifas.' });
  }
});

app.put('/envios/tarifas', authMiddleware, esAdmin, async (req, res) => {
  try {
    if (!Array.isArray(req.body.tarifas) || req.body.tarifas.length > 200) {
      return res.status(400).json({ mensaje: 'La lista de tarifas no es válida.' });
    }
    const costoGeneralIngresado = req.body.costoGeneral;
    const costoGeneral = costoGeneralIngresado === '' || costoGeneralIngresado === null || costoGeneralIngresado === undefined
      ? null
      : Number(costoGeneralIngresado);
    if (costoGeneral !== null && (!Number.isFinite(costoGeneral) || costoGeneral < 0 || costoGeneral > 10000000)) {
      return res.status(400).json({ mensaje: 'El costo general debe ser un importe válido igual o mayor que cero.' });
    }
    const tarifas = req.body.tarifas.map((tarifa) => ({
      prefijoCodigoPostal: normalizarCodigoPostal(tarifa.prefijoCodigoPostal),
      costo: Number(tarifa.costo),
      zona: String(tarifa.zona || '').trim().replace(/\s+/g, ' '),
    }));
    if (tarifas.some((tarifa) => !/^[A-Z0-9]{1,8}$/.test(tarifa.prefijoCodigoPostal)
      || !Number.isFinite(tarifa.costo) || tarifa.costo < 0 || tarifa.costo > 10000000
      || tarifa.zona.length > 80)) {
      return res.status(400).json({ mensaje: 'Revisá los prefijos postales y los costos ingresados.' });
    }
    const prefijos = tarifas.map((tarifa) => tarifa.prefijoCodigoPostal);
    if (new Set(prefijos).size !== prefijos.length) {
      return res.status(400).json({ mensaje: 'No puede haber prefijos postales repetidos.' });
    }
    const configuracion = await ConfiguracionEnvio.findOneAndUpdate(
      { clave: 'envios' },
      { $set: { tarifas, costoGeneral } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    res.json({ tarifas: configuracion.tarifas, costoGeneral: configuracion.costoGeneral, mensaje: 'Tarifas de envío guardadas.' });
  } catch (error) {
    console.error('Error al guardar las tarifas de envío:', error);
    res.status(500).json({ mensaje: 'No se pudieron guardar las tarifas.' });
  }
});

app.get('/envios/codigos-postales', authMiddleware, esAdmin, async (req, res) => {
  try {
    const busqueda = String(req.query.busqueda || '').slice(0, 100);
    const provincia = String(req.query.provincia || '').slice(0, 80);
    const pagina = Number.parseInt(req.query.pagina, 10) || 1;
    const resultado = await buscarCodigosPostales({ busqueda, provincia, pagina, porPagina: 50 });
    res.json(resultado);
  } catch (error) {
    console.error('Error al cargar el catálogo de códigos postales:', error);
    res.status(500).json({ mensaje: 'No se pudo cargar el catálogo de códigos postales.' });
  }
});

app.get('/envios/ubicacion-codigo-postal', authMiddleware, async (req, res) => {
  try {
    const codigoPostal = String(req.query.codigoPostal || '').slice(0, 12);
    const ubicacion = await buscarLocalidadesPorCodigoPostal(codigoPostal);
    if (!ubicacion) return res.status(400).json({ mensaje: 'Ingresá 4 dígitos o un CPA válido para buscar la localidad.' });
    res.json(ubicacion);
  } catch (error) {
    console.error('Error al buscar la ubicación del código postal:', error);
    res.status(500).json({ mensaje: 'No se pudo identificar la ubicación del código postal.' });
  }
});

app.get('/notificaciones/no-leidas', authMiddleware, async (req, res) => {
  try {
    const notificaciones = await Notificacion.find({ usuario: req.usuarioId, leida: false })
      .sort({ createdAt: -1 }).limit(25).lean();
    res.json(notificaciones);
  } catch (error) {
    console.error('Error al cargar las notificaciones:', error);
    res.status(500).json({ mensaje: 'No se pudieron cargar las notificaciones.' });
  }
});

app.patch('/notificaciones/leer', authMiddleware, async (req, res) => {
  try {
    const ids = Array.isArray(req.body.ids) ? req.body.ids.slice(0, 25) : [];
    if (!ids.length) return res.json({ modificadas: 0 });
    const resultado = await Notificacion.updateMany(
      { _id: { $in: ids }, usuario: req.usuarioId, leida: false },
      { $set: { leida: true } }
    );
    res.json({ modificadas: resultado.modifiedCount || 0 });
  } catch (error) {
    console.error('Error al marcar notificaciones como leídas:', error);
    res.status(500).json({ mensaje: 'No se pudieron actualizar las notificaciones.' });
  }
});

app.get('/personalizacion/precios', async (_req, res) => {
  try {
    const configuracion = await ConfiguracionCatalogo.findOne({ clave: 'catalogo' }).select('preciosPersonalizacion').lean();
    const almacenados = configuracion?.preciosPersonalizacion || {};
    const precios = Object.fromEntries(Object.entries(PRECIOS_PERSONALIZACION_DEFAULT).map(([clave, predeterminado]) => {
      const valor = Number(almacenados[clave]);
      return [clave, Number.isFinite(valor) && valor >= 0 ? valor : predeterminado];
    }));
    res.json(precios);
  } catch (error) {
    console.error('Error al consultar precios de personalización:', error);
    res.status(500).json({ mensaje: 'No se pudieron cargar los precios de las prendas personalizadas.' });
  }
});

app.put('/personalizacion/precios', authMiddleware, esAdmin, async (req, res) => {
  try {
    const configuracionActual = await ConfiguracionCatalogo.findOne({ clave: 'catalogo' }).select('preciosPersonalizacion').lean();
    const preciosActuales = configuracionActual?.preciosPersonalizacion || {};
    const precios = {};
    for (const tipo of Object.keys(PRECIOS_PERSONALIZACION_DEFAULT)) {
      const recibido = req.body?.[tipo];
      const precio = recibido === undefined ? Number(preciosActuales[tipo] ?? PRECIOS_PERSONALIZACION_DEFAULT[tipo]) : Number(recibido);
      if (!Number.isFinite(precio) || precio < 0 || precio > 100000000) {
        return res.status(400).json({ mensaje: `Ingresá un precio válido para ${tipo}.` });
      }
      precios[tipo] = Math.round(precio * 100) / 100;
    }
    const configuracion = await ConfiguracionCatalogo.findOneAndUpdate(
      { clave: 'catalogo' },
      { $set: { preciosPersonalizacion: precios } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).lean();
    res.json({ preciosPersonalizacion: configuracion.preciosPersonalizacion, mensaje: 'Precios de personalización actualizados.' });
  } catch (error) {
    console.error('Error al guardar precios de personalización:', error);
    res.status(500).json({ mensaje: 'No se pudieron guardar los precios de las prendas personalizadas.' });
  }
});

app.get('/catalogo/opciones', async (req, res) => {
  try {
    const [configuracion, temporadasEnUso, marcasEnUso, equiposEnUso, categoriasEnUso] = await Promise.all([
      ConfiguracionCatalogo.findOne({ clave: 'catalogo' }).lean(),
      Camiseta.distinct('temporada', { temporada: { $nin: [null, ''] } }),
      Camiseta.distinct('marca', { marca: { $nin: [null, ''] } }),
      Camiseta.distinct('equipo', { equipo: { $nin: [null, ''] } }),
      Camiseta.distinct('categoriaProducto', { categoriaProducto: { $nin: [null, ''] } }),
    ]);
    res.json({
      tiposCamiseta: [...new Set([...tiposCamisetaBase, ...(configuracion?.tiposCamiseta || [])])],
      categoriasColeccion: [...new Set([...categoriasColeccionBase, ...(configuracion?.categoriasColeccion || [])])],
      temporadas: [...new Set([...(configuracion?.temporadas || []), ...temporadasEnUso])],
      marcas: unirOpcionesCatalogo(configuracion?.marcas || [], marcasEnUso),
      equipos: unirOpcionesCatalogo(configuracion?.equipos || [], equiposEnUso),
      categoriasProducto: [...new Map([
        ...(configuracion?.categoriasProducto || []),
        ...categoriasEnUso.filter((categoria) => !categoriasProductoBase.includes(String(categoria).toLocaleLowerCase('es'))),
      ].map((categoria) => [String(categoria).toLocaleLowerCase('es'), String(categoria).trim()])).values()],
    });
  } catch (error) {
    console.error('Error al cargar opciones del catálogo:', error);
    res.status(500).json({ mensaje: 'No se pudieron cargar las opciones del catálogo.' });
  }
});

app.post('/catalogo/opciones/categorias-producto', authMiddleware, esAdmin, async (req, res) => {
  try {
    const categoria = String(req.body?.categoria || '').trim().replace(/\s+/g, ' ');
    if (!categoria || categoria.length > 60) return res.status(400).json({ mensaje: 'La categoría debe tener entre 1 y 60 caracteres.' });
    if (!categoriasProductoBase.includes(categoria.toLocaleLowerCase('es'))) {
      const actual = await ConfiguracionCatalogo.findOne({ clave: 'catalogo' }).lean();
      const guardada = (actual?.categoriasProducto || []).find((valor) => valor.toLocaleLowerCase('es') === categoria.toLocaleLowerCase('es'));
      if (!guardada) {
        const categoriasProducto = [...(actual?.categoriasProducto || []), categoria];
        await ConfiguracionCatalogo.findOneAndUpdate(
          { clave: 'catalogo' },
          { $set: { categoriasProducto } },
          { new: true, upsert: true, setDefaultsOnInsert: true }
        );
      }
    }
    const configuracion = await ConfiguracionCatalogo.findOne({ clave: 'catalogo' }).lean();
    res.json({ categoriasProducto: configuracion?.categoriasProducto || [], mensaje: 'Categoría guardada en el catálogo.' });
  } catch (error) {
    console.error('Error al agregar categoría de producto:', error);
    res.status(500).json({ mensaje: 'No se pudo guardar la categoría.' });
  }
});

app.get('/proveedores', authMiddleware, esAdmin, async (_req, res) => {
  try {
    const proveedores = await Proveedor.find().sort({ nombre: 1 }).lean();
    const ids = proveedores.map((proveedor) => proveedor._id);
    const productos = ids.length ? await Camiseta.find({ proveedor: { $in: ids } })
      .select('_id proveedor nombre categoriaProducto marca equipo precio costoCompra monedaCosto codigoProveedor imagen stock stockMinimo stockCritico stockAgotado stockPorTalle talles colores')
      .sort({ nombre: 1 }).lean() : [];
    const porProveedor = new Map(proveedores.map((proveedor) => [String(proveedor._id), []]));
    productos.forEach((producto) => porProveedor.get(String(producto.proveedor))?.push(producto));
    res.json(proveedores.map((proveedor) => ({ ...proveedor, productos: porProveedor.get(String(proveedor._id)) || [] })));
  } catch (error) {
    console.error('Error al cargar proveedores:', error);
    res.status(500).json({ mensaje: 'No se pudieron cargar los proveedores.' });
  }
});

app.post('/proveedores', authMiddleware, esAdmin, async (req, res) => {
  try {
    const datos = normalizarDatosProveedor(req.body);
    if (!datos.nombre) return res.status(400).json({ mensaje: 'El nombre del proveedor es obligatorio.' });
    if (datos.email && !/^\S+@\S+\.\S+$/.test(datos.email)) return res.status(400).json({ mensaje: 'Ingresá un correo válido para el proveedor.' });
    if (datos.cuit && datos.cuit.length !== 11) return res.status(400).json({ mensaje: 'El CUIT debe tener 11 dígitos.' });
    if (!Number.isInteger(datos.plazoEntregaDias) || datos.plazoEntregaDias < 0 || datos.plazoEntregaDias > 3650
      || !Number.isFinite(datos.montoMinimoCompra) || datos.montoMinimoCompra < 0) return res.status(400).json({ mensaje: 'Revisá el plazo de entrega y el mínimo de compra.' });
    const criteriosDuplicados = [{ nombre: new RegExp(`^${escaparRegex(datos.nombre)}$`, 'i') }];
    if (datos.cuit) criteriosDuplicados.push({ cuit: datos.cuit });
    if (await Proveedor.findOne({ $or: criteriosDuplicados })) return res.status(409).json({ mensaje: 'Ya existe un proveedor con ese nombre o CUIT.' });
    const proveedor = await Proveedor.create(datos);
    res.status(201).json(proveedor);
  } catch (error) {
    console.error('Error al crear proveedor:', error);
    if (error.code === 11000) return res.status(409).json({ mensaje: 'Ya existe un proveedor con ese CUIT.' });
    res.status(500).json({ mensaje: 'No se pudo guardar el proveedor.' });
  }
});

app.put('/proveedores/:id', authMiddleware, esAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ mensaje: 'El proveedor solicitado no es válido.' });
    const datos = normalizarDatosProveedor(req.body);
    if (!datos.nombre) return res.status(400).json({ mensaje: 'El nombre del proveedor es obligatorio.' });
    if (datos.email && !/^\S+@\S+\.\S+$/.test(datos.email)) return res.status(400).json({ mensaje: 'Ingresá un correo válido para el proveedor.' });
    if (datos.cuit && datos.cuit.length !== 11) return res.status(400).json({ mensaje: 'El CUIT debe tener 11 dígitos.' });
    if (!Number.isInteger(datos.plazoEntregaDias) || datos.plazoEntregaDias < 0 || datos.plazoEntregaDias > 3650
      || !Number.isFinite(datos.montoMinimoCompra) || datos.montoMinimoCompra < 0) return res.status(400).json({ mensaje: 'Revisá el plazo de entrega y el mínimo de compra.' });
    const criteriosDuplicados = [{ nombre: new RegExp(`^${escaparRegex(datos.nombre)}$`, 'i') }];
    if (datos.cuit) criteriosDuplicados.push({ cuit: datos.cuit });
    const duplicado = await Proveedor.findOne({ _id: { $ne: req.params.id }, $or: criteriosDuplicados });
    if (duplicado) return res.status(409).json({ mensaje: 'Ya existe otro proveedor con ese nombre o CUIT.' });
    const cambiosProveedor = { $set: datos };
    if (!datos.cuit) cambiosProveedor.$unset = { cuit: 1 };
    const proveedor = await Proveedor.findByIdAndUpdate(req.params.id, cambiosProveedor, { new: true, runValidators: true });
    if (!proveedor) return res.status(404).json({ mensaje: 'No se encontró el proveedor.' });
    res.json(proveedor);
  } catch (error) {
    console.error('Error al actualizar proveedor:', error);
    if (error.code === 11000) return res.status(409).json({ mensaje: 'Ya existe otro proveedor con ese CUIT.' });
    res.status(500).json({ mensaje: 'No se pudo actualizar el proveedor.' });
  }
});

app.get('/proveedores/compras', authMiddleware, esAdmin, async (_req, res) => {
  try {
    const compras = await CompraProveedor.find().populate('proveedor', 'nombre codigo moneda').populate('productos.producto', 'nombre imagen categoriaProducto').sort({ fechaPedido: -1, _id: -1 }).limit(200).lean();
    res.json(compras);
  } catch (error) {
    console.error('Error al cargar compras a proveedores:', error);
    res.status(500).json({ mensaje: 'No se pudieron cargar las compras a proveedores.' });
  }
});

app.post('/proveedores/compras', authMiddleware, esAdmin, async (req, res) => {
  try {
    const proveedorId = String(req.body?.proveedor || '').trim();
    if (!mongoose.isValidObjectId(proveedorId)) return res.status(400).json({ mensaje: 'Seleccioná un proveedor válido.' });
    const proveedor = await Proveedor.findOne({ _id: proveedorId, activo: true });
    if (!proveedor) return res.status(404).json({ mensaje: 'El proveedor no existe o está inactivo.' });
    if (!Array.isArray(req.body?.productos) || req.body.productos.length < 1 || req.body.productos.length > 100) {
      return res.status(400).json({ mensaje: 'La orden debe incluir entre 1 y 100 renglones de productos.' });
    }
    const moneda = String(req.body?.moneda || proveedor.moneda || 'ARS').toUpperCase();
    const costoEnvio = Number(req.body?.costoEnvio || 0);
    if (!['ARS', 'USD'].includes(moneda) || !Number.isFinite(costoEnvio) || costoEnvio < 0) {
      return res.status(400).json({ mensaje: 'La moneda o el costo de envío de la compra no son válidos.' });
    }
    const productosCompra = [];
    let subtotal = 0;
    for (const linea of req.body.productos) {
      const productoId = String(linea?.producto || '').trim();
      if (!mongoose.isValidObjectId(productoId)) return res.status(400).json({ mensaje: 'Uno de los productos de la orden no es válido.' });
      const producto = await Camiseta.findById(productoId).select('nombre categoriaProducto talles colores stockPorTalle proveedor costoCompra monedaCosto').lean();
      if (!producto) return res.status(404).json({ mensaje: 'Uno de los productos seleccionados ya no existe.' });
      const cantidad = Number(linea.cantidad);
      const costoUnitario = Number(linea.costoUnitario);
      const talle = String(linea.talle || '').trim().toUpperCase();
      const color = String(linea.color || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 100000 || !Number.isFinite(costoUnitario) || costoUnitario < 0) {
        return res.status(400).json({ mensaje: `Revisá la cantidad y el costo de ${producto.nombre}.` });
      }
      if ((producto.talles || []).length && !(producto.stockPorTalle || []).length) {
        return res.status(400).json({ mensaje: `Configurá el stock por talle de ${producto.nombre} antes de registrar compras.` });
      }
      if ((producto.stockPorTalle || []).length) {
        const variante = (producto.stockPorTalle || []).find((fila) => claveStockVariante(fila.talle, fila.color) === claveStockVariante(talle, color));
        if (!variante || (producto.talles || []).length && !talle || (producto.colores || []).length && !color) {
          return res.status(400).json({ mensaje: `Configurá el stock por talle y color de ${producto.nombre} antes de registrar compras.` });
        }
      }
      const variante = (producto.stockPorTalle || []).find((fila) => claveStockVariante(fila.talle, fila.color) === claveStockVariante(talle, color));
      const importe = cantidad * costoUnitario;
      subtotal += importe;
      productosCompra.push({
        producto: producto._id,
        nombreProducto: producto.nombre,
        categoriaProducto: producto.categoriaProducto || '',
        talle,
        color,
        sku: variante?.sku || '',
        cantidad,
        costoUnitario,
        cantidadRecibida: 0,
      });
    }
    const fechaPedido = req.body.fechaPedido ? new Date(req.body.fechaPedido) : new Date();
    const fechaEntregaEstimada = req.body.fechaEntregaEstimada ? new Date(req.body.fechaEntregaEstimada) : null;
    if (!Number.isFinite(fechaPedido.getTime()) || fechaEntregaEstimada && !Number.isFinite(fechaEntregaEstimada.getTime())) {
      return res.status(400).json({ mensaje: 'Las fechas de la orden no son válidas.' });
    }
    const numeroOrden = String(req.body.numeroOrden || '').trim().slice(0, 80) || `OC-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;
    const compra = await CompraProveedor.create({
      proveedor: proveedor._id,
      numeroOrden,
      numeroFactura: String(req.body.numeroFactura || '').trim().slice(0, 80),
      estadoPago: ['pendiente', 'parcial', 'pagado'].includes(req.body.estadoPago) ? req.body.estadoPago : 'pendiente',
      moneda,
      fechaPedido,
      fechaEntregaEstimada,
      productos: productosCompra,
      subtotal,
      costoEnvio,
      total: subtotal + costoEnvio,
      observaciones: String(req.body.observaciones || '').trim().slice(0, 1200),
      creadoPor: req.usuarioId,
    });
    res.status(201).json(compra);
  } catch (error) {
    console.error('Error al crear una compra a proveedor:', error);
    res.status(500).json({ mensaje: 'No se pudo registrar la compra a proveedor.' });
  }
});

app.post('/proveedores/compras/:id/recibir', authMiddleware, esAdmin, async (req, res) => {
  let compraEnCurso;
  const incrementosAplicados = [];
  const costosAplicados = [];
  const clavesMovimientos = [];
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ mensaje: 'La orden de compra no es válida.' });
    compraEnCurso = await CompraProveedor.findOneAndUpdate(
      { _id: req.params.id, estado: { $in: ['pendiente', 'parcial'] } },
      { $set: { estado: 'procesando' } },
      { new: true }
    ).populate('proveedor', 'nombre');
    if (!compraEnCurso) return res.status(409).json({ mensaje: 'La compra ya fue recibida, cancelada o está siendo procesada.' });
    if (!Array.isArray(req.body?.productos) || !req.body.productos.length) {
      throw Object.assign(new Error('Indicá cuántas unidades recibiste de cada renglón.'), { statusCode: 400 });
    }
    const recibidas = new Map();
    const idsLineaCompra = new Set(compraEnCurso.productos.map((item) => String(item._id)));
    for (const entrada of req.body.productos) {
      const id = String(entrada?.itemId || '');
      const cantidad = Number(entrada?.cantidad);
      if (!mongoose.isValidObjectId(id) || !idsLineaCompra.has(id) || !Number.isInteger(cantidad) || cantidad < 0) {
        throw Object.assign(new Error('Las cantidades recibidas deben ser números enteros iguales o mayores que cero.'), { statusCode: 400 });
      }
      recibidas.set(id, (recibidas.get(id) || 0) + cantidad);
    }
    const lineasRecibidas = [];
    for (const item of compraEnCurso.productos) {
      const faltante = Number(item.cantidad || 0) - Number(item.cantidadRecibida || 0);
      const cantidad = recibidas.get(String(item._id)) || 0;
      if (cantidad > faltante) throw Object.assign(new Error(`La cantidad recibida de ${item.nombreProducto} supera lo pendiente.`), { statusCode: 400 });
      if (cantidad > 0) lineasRecibidas.push({ item, cantidad });
    }
    if ([...recibidas.values()].reduce((total, cantidad) => total + cantidad, 0) < 1) {
      throw Object.assign(new Error('Ingresá al menos una unidad recibida.'), { statusCode: 400 });
    }

    const productosCache = new Map();
    const productosAntes = new Map();
    const costosRecibidos = new Map();
    for (const { item, cantidad } of lineasRecibidas) {
      const productoId = String(item.producto);
      let producto = productosCache.get(productoId);
      if (!producto) {
        producto = await Camiseta.findById(productoId).lean();
        if (!producto) throw Object.assign(new Error(`El producto ${item.nombreProducto} ya no existe.`), { statusCode: 409 });
        productosCache.set(productoId, producto);
        productosAntes.set(productoId, producto);
      }
      const costoActualizado = costosRecibidos.get(productoId) || { cantidad: 0, importe: 0 };
      costoActualizado.cantidad += cantidad;
      costoActualizado.importe += cantidad * Number(item.costoUnitario || 0);
      costosRecibidos.set(productoId, costoActualizado);
      const tieneVariantes = (producto.stockPorTalle || []).length > 0;
      if (tieneVariantes) {
        const variante = producto.stockPorTalle.find((fila) => claveStockVariante(fila.talle, fila.color) === claveStockVariante(item.talle, item.color));
        if (!variante) throw Object.assign(new Error(`La variante ${item.talle} / ${item.color} de ${item.nombreProducto} ya no existe.`), { statusCode: 409 });
        const resultado = await Camiseta.findOneAndUpdate(
          { _id: producto._id, stockPorTalle: { $elemMatch: { talle: variante.talle, color: variante.color, sku: variante.sku } } },
          { $inc: { 'stockPorTalle.$.stock': cantidad, stock: cantidad } },
          { new: true }
        ).lean();
        if (!resultado) throw Object.assign(new Error(`No se pudo actualizar el stock de ${item.nombreProducto}.`), { statusCode: 409 });
        incrementosAplicados.push({ producto: producto._id, talle: variante.talle, color: variante.color, cantidad });
        const actualizado = resultado.stockPorTalle.find((fila) => claveStockVariante(fila.talle, fila.color) === claveStockVariante(item.talle, item.color));
        productosCache.set(productoId, resultado);
        const operacionKey = `compra:${compraEnCurso._id}:${item._id}:${Number(item.cantidadRecibida || 0) + cantidad}`;
        clavesMovimientos.push(operacionKey);
        await MovimientoStock.create({
          producto: producto._id, nombreProducto: item.nombreProducto, tipo: 'reposicion', talle: item.talle, color: item.color, sku: item.sku || actualizado?.sku || '',
          cantidad, stockAnterior: Math.max(0, Number(actualizado?.stock || 0) - cantidad), stockNuevo: Number(actualizado?.stock || 0),
          motivo: `Compra a ${compraEnCurso.proveedor?.nombre || 'proveedor'} · ${compraEnCurso.numeroOrden}`, usuario: req.usuarioId, usuarioEmail: req.usuarioEmail,
          referencia: String(compraEnCurso._id), operacionKey,
        });
      } else {
        if ((producto.talles || []).length) throw Object.assign(new Error(`Configurá el desglose de stock de ${item.nombreProducto} antes de recibir esta compra.`), { statusCode: 409 });
        const resultado = await Camiseta.findByIdAndUpdate(producto._id, { $inc: { stock: cantidad } }, { new: true }).lean();
        if (!resultado) throw Object.assign(new Error(`No se pudo actualizar el stock de ${item.nombreProducto}.`), { statusCode: 409 });
        incrementosAplicados.push({ producto: producto._id, talle: '', color: '', cantidad });
        productosCache.set(productoId, resultado);
        const operacionKey = `compra:${compraEnCurso._id}:${item._id}:${Number(item.cantidadRecibida || 0) + cantidad}`;
        clavesMovimientos.push(operacionKey);
        await MovimientoStock.create({
          producto: producto._id, nombreProducto: item.nombreProducto, tipo: 'reposicion', talle: '', color: '', sku: '',
          cantidad, stockAnterior: Math.max(0, Number(resultado.stock || 0) - cantidad), stockNuevo: Number(resultado.stock || 0),
          motivo: `Compra a ${compraEnCurso.proveedor?.nombre || 'proveedor'} · ${compraEnCurso.numeroOrden}`, usuario: req.usuarioId, usuarioEmail: req.usuarioEmail,
          referencia: String(compraEnCurso._id), operacionKey,
        });
      }
      item.cantidadRecibida = Number(item.cantidadRecibida || 0) + cantidad;
    }
    for (const [productoId, recibido] of costosRecibidos.entries()) {
      const anterior = productosAntes.get(productoId);
      if (!anterior) continue;
      const stockActual = Number(anterior.stock || 0);
      const mismaMoneda = String(anterior.monedaCosto || 'ARS') === compraEnCurso.moneda;
      const unidadesBase = mismaMoneda ? stockActual : 0;
      const costoBase = mismaMoneda ? Number(anterior.costoCompra || 0) * unidadesBase : 0;
      const costoPromedio = Math.round(((costoBase + recibido.importe) / (unidadesBase + recibido.cantidad)) * 100) / 100;
      const actualizado = await Camiseta.updateOne({ _id: productoId }, { $set: { costoCompra: costoPromedio, monedaCosto: compraEnCurso.moneda } });
      if (!actualizado.matchedCount) throw Object.assign(new Error(`El producto ${anterior.nombre} ya no existe.`), { statusCode: 409 });
      costosAplicados.push({ producto: productoId, costoCompra: anterior.costoCompra || 0, monedaCosto: anterior.monedaCosto || 'ARS' });
    }
    const completa = compraEnCurso.productos.every((item) => Number(item.cantidadRecibida || 0) >= Number(item.cantidad || 0));
    compraEnCurso.estado = completa ? 'recibida' : 'parcial';
    if (completa) compraEnCurso.fechaRecepcion = new Date();
    await compraEnCurso.save();
    res.json({ compra: compraEnCurso, productosActualizados: [...productosCache.values()] });
  } catch (error) {
    await Promise.all(incrementosAplicados.map(({ producto, talle, color, cantidad }) => {
      if (talle || color) return Camiseta.updateOne({ _id: producto, stockPorTalle: { $elemMatch: { talle, color } } }, { $inc: { 'stockPorTalle.$.stock': -cantidad, stock: -cantidad } });
      return Camiseta.updateOne({ _id: producto }, { $inc: { stock: -cantidad } });
    }).map((promesa) => Promise.resolve(promesa).catch(() => null)));
    await Promise.all(costosAplicados.map((costo) => Camiseta.updateOne({ _id: costo.producto }, { $set: { costoCompra: costo.costoCompra, monedaCosto: costo.monedaCosto } }).catch(() => null)));
    if (clavesMovimientos.length) await MovimientoStock.deleteMany({ operacionKey: { $in: clavesMovimientos } }).catch(() => null);
    if (compraEnCurso) {
      const compraPersistida = await CompraProveedor.findById(compraEnCurso._id).select('productos.cantidadRecibida').lean().catch(() => null);
      const estadoAnterior = compraPersistida?.productos?.some((item) => Number(item.cantidadRecibida || 0) > 0) ? 'parcial' : 'pendiente';
      await CompraProveedor.updateOne({ _id: compraEnCurso._id, estado: 'procesando' }, { $set: { estado: estadoAnterior } }).catch(() => null);
    }
    const status = error.statusCode || 500;
    if (status === 500) console.error('Error al recibir la compra de proveedor:', error);
    res.status(status).json({ mensaje: error.message || 'No se pudo recibir la compra.' });
  }
});

app.patch('/proveedores/compras/:id/pago', authMiddleware, esAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ mensaje: 'La orden de compra no es válida.' });
    const estadoPago = String(req.body?.estadoPago || '');
    if (!['pendiente', 'parcial', 'pagado'].includes(estadoPago)) return res.status(400).json({ mensaje: 'El estado de pago no es válido.' });
    const compra = await CompraProveedor.findByIdAndUpdate(req.params.id, { $set: { estadoPago } }, { new: true, runValidators: true });
    if (!compra) return res.status(404).json({ mensaje: 'No se encontró la compra.' });
    res.json(compra);
  } catch (error) {
    res.status(500).json({ mensaje: 'No se pudo actualizar el estado de pago.' });
  }
});

app.post('/proveedores/compras/:id/cancelar', authMiddleware, esAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ mensaje: 'La orden de compra no es válida.' });
    const compra = await CompraProveedor.findOneAndUpdate(
      { _id: req.params.id, estado: 'pendiente', 'productos.cantidadRecibida': 0 },
      { $set: { estado: 'cancelada' } },
      { new: true }
    );
    if (!compra) return res.status(409).json({ mensaje: 'Solo se pueden cancelar compras pendientes que todavía no tengan unidades recibidas.' });
    res.json(compra);
  } catch (error) {
    res.status(500).json({ mensaje: 'No se pudo cancelar la compra.' });
  }
});

app.delete('/proveedores/:id', authMiddleware, esAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ mensaje: 'El proveedor solicitado no es válido.' });
    if (await Camiseta.exists({ proveedor: req.params.id })) {
      return res.status(409).json({ mensaje: 'No se puede eliminar este proveedor porque está asignado a uno o más productos.' });
    }
    if (await CompraProveedor.exists({ proveedor: req.params.id })) {
      return res.status(409).json({ mensaje: 'Este proveedor tiene órdenes de compra registradas. Desactivalo para conservar su historial.' });
    }
    const proveedor = await Proveedor.findByIdAndDelete(req.params.id);
    if (!proveedor) return res.status(404).json({ mensaje: 'No se encontró el proveedor.' });
    res.json({ mensaje: 'Proveedor eliminado.' });
  } catch (error) {
    console.error('Error al eliminar proveedor:', error);
    res.status(500).json({ mensaje: 'No se pudo eliminar el proveedor.' });
  }
});

app.post('/catalogo/opciones/categorias-coleccion', authMiddleware, esAdmin, async (req, res) => {
  try {
    const categoria = String(req.body?.categoria || '').trim().replace(/\s+/g, ' ');
    if (!categoria || categoria.length > 80) return res.status(400).json({ mensaje: 'La opción debe tener entre 1 y 80 caracteres.' });
    if (!categoriasColeccionBase.some((opcion) => opcion.toLocaleLowerCase('es') === categoria.toLocaleLowerCase('es'))) {
      const configuracion = await ConfiguracionCatalogo.findOneAndUpdate(
        { clave: 'catalogo' },
        { $addToSet: { categoriasColeccion: categoria } },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      );
      const coincidencia = configuracion.categoriasColeccion.find((opcion) => opcion.toLocaleLowerCase('es') === categoria.toLocaleLowerCase('es'));
      if (coincidencia !== categoria) {
        configuracion.categoriasColeccion = [...new Set(configuracion.categoriasColeccion.filter((opcion) => opcion.toLocaleLowerCase('es') !== categoria.toLocaleLowerCase('es')))];
        configuracion.categoriasColeccion.push(categoria);
        await configuracion.save();
      }
    }
    const configuracionActual = await ConfiguracionCatalogo.findOne({ clave: 'catalogo' }).lean();
    res.json({ categoriasColeccion: [...new Set([...categoriasColeccionBase, ...(configuracionActual?.categoriasColeccion || [])])] });
  } catch (error) {
    console.error('Error al agregar opción de colección:', error);
    res.status(500).json({ mensaje: 'No se pudo guardar la nueva opción.' });
  }
});

app.post('/catalogo/opciones/temporadas', authMiddleware, esAdmin, async (req, res) => {
  try {
    const temporada = String(req.body?.temporada || '').trim().replace(/\s+/g, ' ');
    if (!temporada || temporada.length > 32) return res.status(400).json({ mensaje: 'La temporada debe tener entre 1 y 32 caracteres.' });
    const configuracion = await ConfiguracionCatalogo.findOneAndUpdate(
      { clave: 'catalogo' },
      { $addToSet: { temporadas: temporada } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    const coincidencia = configuracion.temporadas.find((opcion) => opcion.toLocaleLowerCase('es') === temporada.toLocaleLowerCase('es'));
    if (coincidencia !== temporada) {
      configuracion.temporadas = [...new Set(configuracion.temporadas.filter((opcion) => opcion.toLocaleLowerCase('es') !== temporada.toLocaleLowerCase('es')))];
      configuracion.temporadas.push(temporada);
      await configuracion.save();
    }
    res.json({ temporadas: [...new Set(configuracion.temporadas)] });
  } catch (error) {
    console.error('Error al agregar temporada:', error);
    res.status(500).json({ mensaje: 'No se pudo guardar la temporada.' });
  }
});

app.post('/catalogo/opciones/tipos-camiseta', authMiddleware, esAdmin, async (req, res) => {
  try {
    const tipo = String(req.body?.tipo || '').trim().replace(/\s+/g, ' ');
    if (!tipo || tipo.length > 80) return res.status(400).json({ mensaje: 'El tipo debe tener entre 1 y 80 caracteres.' });
    if (!tiposCamisetaBase.some((opcion) => opcion.toLocaleLowerCase('es') === tipo.toLocaleLowerCase('es'))) {
      const configuracion = await ConfiguracionCatalogo.findOneAndUpdate(
        { clave: 'catalogo' },
        { $addToSet: { tiposCamiseta: tipo } },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      );
      const coincidencia = configuracion.tiposCamiseta.find((opcion) => opcion.toLocaleLowerCase('es') === tipo.toLocaleLowerCase('es'));
      if (coincidencia !== tipo) {
        configuracion.tiposCamiseta = [...new Set(configuracion.tiposCamiseta.filter((opcion) => opcion.toLocaleLowerCase('es') !== tipo.toLocaleLowerCase('es')))];
        configuracion.tiposCamiseta.push(tipo);
        await configuracion.save();
      }
    }
    const configuracionActual = await ConfiguracionCatalogo.findOne({ clave: 'catalogo' }).lean();
    res.json({ tiposCamiseta: [...new Set([...tiposCamisetaBase, ...(configuracionActual?.tiposCamiseta || [])])] });
  } catch (error) {
    console.error('Error al agregar tipo de camiseta:', error);
    res.status(500).json({ mensaje: 'No se pudo guardar la nueva opción.' });
  }
});

async function persistirOpcionCatalogo(campo, campoProducto, valor) {
  const configuracionPrevia = await ConfiguracionCatalogo.findOne({ clave: 'catalogo' }).select(campo).lean();
  const yaExiste = (configuracionPrevia?.[campo] || []).some((opcion) => opcion.toLocaleLowerCase('es') === valor.toLocaleLowerCase('es'));
  if (!yaExiste) {
    await ConfiguracionCatalogo.findOneAndUpdate(
      { clave: 'catalogo' },
      { $addToSet: { [campo]: valor } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
  }

  const [configuracionActual, opcionesEnUso] = await Promise.all([
    ConfiguracionCatalogo.findOne({ clave: 'catalogo' }).select(campo).lean(),
    Camiseta.distinct(campoProducto, { [campoProducto]: { $nin: [null, ''] } }),
  ]);
  return unirOpcionesCatalogo(configuracionActual?.[campo] || [], opcionesEnUso);
}

app.post('/catalogo/opciones/marcas', authMiddleware, esAdmin, async (req, res) => {
  try {
    const marca = String(req.body?.marca || '').trim().replace(/\s+/g, ' ');
    if (!marca || marca.length > 100) return res.status(400).json({ mensaje: 'La marca debe tener entre 1 y 100 caracteres.' });
    res.json({ marcas: await persistirOpcionCatalogo('marcas', 'marca', marca) });
  } catch (error) {
    console.error('Error al agregar marca al catálogo:', error);
    res.status(500).json({ mensaje: 'No se pudo guardar la nueva marca.' });
  }
});

app.post('/catalogo/opciones/equipos', authMiddleware, esAdmin, async (req, res) => {
  try {
    const equipo = String(req.body?.equipo || '').trim().replace(/\s+/g, ' ');
    if (!equipo || equipo.length > 100) return res.status(400).json({ mensaje: 'El equipo debe tener entre 1 y 100 caracteres.' });
    res.json({ equipos: await persistirOpcionCatalogo('equipos', 'equipo', equipo) });
  } catch (error) {
    console.error('Error al agregar equipo al catálogo:', error);
    res.status(500).json({ mensaje: 'No se pudo guardar el nuevo equipo.' });
  }
});

// 📌 Ruta para debug de sesión
app.get('/yo', authMiddleware, (req, res) => {
  res.json({ usuarioId: req.usuarioId, email: req.usuarioEmail });
});

// 🧍 Registro
app.post('/registro', limitarAcceso, async (req, res) => {
  try {
    const nombre = String(req.body.nombre || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!nombre || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8) {
      return res.status(400).json({ mensaje: 'Ingresá nombre, correo válido y contraseña de al menos 8 caracteres.' });
    }
    const existe = await Usuario.findOne({ email });
    if (existe) return res.status(400).json({ mensaje: 'El email ya está registrado' });

    const nuevoUsuario = new Usuario({ nombre, email, password });
    await nuevoUsuario.save();

    res.status(201).json({ mensaje: 'Usuario registrado correctamente' });
  } catch (err) {
    console.error("Error en registro:", err);
    res.status(500).json({ mensaje: 'Error al registrar usuario' });
  }
});

// 🔑 Login
app.post('/login', limitarAcceso, async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!email || !password) return res.status(400).json({ mensaje: 'Ingresá correo y contraseña.' });
    if (!process.env.JWT_SECRET) return res.status(503).json({ mensaje: 'La autenticación no está configurada.' });
    const usuario = await Usuario.findOne({ email }).select('+password');
    if (!usuario || !usuario.password) return res.status(401).json({ mensaje: 'Credenciales inválidas' });

    const valido = await bcrypt.compare(password, usuario.password);
    if (!usuario.password || !valido) return res.status(401).json({ mensaje: 'Credenciales inválidas' });

    const token = jwt.sign(
      { id: usuario._id, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol },
      process.env.JWT_SECRET,
      { expiresIn: '14d' }
    );

    res.json({ mensaje: 'Login exitoso', token, nombre: usuario.nombre, rol: usuario.rol, foto: usuario.foto });
  } catch (err) {
    console.error("Error en login:", err);
    res.status(500).json({ mensaje: 'Error en el login' });
  }
});

// 👕 Crear camiseta
app.post('/camisetas', authMiddleware, esAdmin, uploadImagenesCamiseta.array('imagenes', 8), async (req, res) => {
  try {
    const body = req.body || {};
    const tipoCamiseta = String(body.tipoCamiseta || 'otra').trim().slice(0, 80) || 'otra';
    const nombre = String(body.nombre || (nombresTipoCamiseta[tipoCamiseta] || '')).trim();
    const categoriaProducto = String(body.categoriaProducto || 'camiseta-futbol').trim().slice(0, 60);
    const tallesNormalizados = normalizarLista(body.talles).map((talle) => talle.toUpperCase());
    const { imagenes, portada } = obtenerImagenesDelFormulario(req);
    const marca = String(body.marca || '').trim();
    const equipo = String(body.equipo || '').trim();
    const proveedorId = String(body.proveedor || '').trim();
    const precio = Number(body.precio);
    const costoCompra = body.costoCompra === '' || body.costoCompra === undefined ? 0 : Number(body.costoCompra);
    const codigoProveedor = String(body.codigoProveedor || '').trim().replace(/\s+/g, '-').slice(0, 80);
    const monedaCosto = String(body.monedaCosto || 'ARS').toUpperCase();
    const colores = normalizarColores(body.colores);
    const nuevoId = new mongoose.Types.ObjectId();
    const filasStockRecibidas = body.stockPorTalle === undefined ? [] : normalizarStockPorTalle(body.stockPorTalle);
    const stockPorTalle = filasStockRecibidas?.map((fila) => ({
      ...fila,
      sku: fila.sku || skuVarianteAutomatico(nuevoId, fila.talle, fila.color),
    }));
    const stock = stockPorTalle?.length ? stockPorTalle.reduce((total, fila) => total + fila.stock, 0) : Number(body.stock);
    const stockMinimo = body.stockMinimo === undefined ? 3 : Number(body.stockMinimo);
    const stockCritico = body.stockCritico === undefined ? 1 : Number(body.stockCritico);
    const stockAgotado = body.stockAgotado === undefined ? 0 : Number(body.stockAgotado);
    const descripcion = String(body.descripcion || '').trim();
    const novedad = normalizarBooleano(body.novedad);
    const categorias = normalizarCategorias(body.categorias);
    const temporada = String(body.temporada || '').trim();
    if (!nombre || !categoriaProducto || marca.length > 100 || equipo.length > 100 || !Number.isFinite(precio) || precio <= 0
      || !Number.isFinite(costoCompra) || costoCompra < 0 || !['ARS', 'USD'].includes(monedaCosto)
      || !Number.isInteger(stock) || stock < 0
      || !Number.isInteger(stockMinimo) || stockMinimo < 0 || stockMinimo > 1000
      || !Number.isInteger(stockCritico) || stockCritico < 0 || stockCritico > stockMinimo
      || !Number.isInteger(stockAgotado) || stockAgotado < 0 || stockAgotado > stockCritico
      || (proveedorId && !mongoose.isValidObjectId(proveedorId))
      || stockPorTalle === null
      || (stockPorTalle.length && !variantesStockValidas(stockPorTalle, tallesNormalizados, colores))
      || new Set(tallesNormalizados).size !== tallesNormalizados.length
      || !imagenes.length || imagenes.length > 8 || !portada || descripcion.length > 1200 || temporada.length > 32) {
      await borrarSubidasFallidas(req.files);
      return res.status(400).json({ mensaje: 'Revisá la categoría, el nombre, el precio, el stock, las variantes y las fotos del producto.' });
    }
    if (proveedorId && !(await Proveedor.exists({ _id: proveedorId }))) {
      await borrarSubidasFallidas(req.files);
      return res.status(400).json({ mensaje: 'El proveedor seleccionado no existe.' });
    }
    const nuevaCamiseta = new Camiseta({
      _id: nuevoId,
      nombre, categoriaProducto, tipoCamiseta, novedad, categorias, temporada, marca, equipo, proveedor: proveedorId || null, codigoProveedor, costoCompra, monedaCosto, precio, imagen: portada, imagenes, descripcion, stock, stockMinimo, stockCritico, stockAgotado,
      talles: tallesNormalizados,
      colores,
      stockPorTalle,
    });
    const movimientosIniciales = crearMovimientosDeCambio({
      anterior: { _id: nuevaCamiseta._id, nombre: nuevaCamiseta.nombre, stock: 0, stockPorTalle: [] },
      nuevo: nuevaCamiseta,
      tipo: 'apertura',
      motivo: 'Stock inicial del producto',
      usuario: req.usuarioId,
      usuarioEmail: req.usuarioEmail,
    });
    const movimientosGuardados = await insertarMovimientos(movimientosIniciales);
    try {
      await nuevaCamiseta.save();
    } catch (error) {
      await eliminarMovimientos(movimientosGuardados);
      throw error;
    }
    res.status(201).json(nuevaCamiseta);
  } catch (error) {
    await borrarSubidasFallidas(req.files);
    console.error('Error al crear producto:', error);
    res.status(400).json({ error: 'Error al crear el producto' });
  }
});

// 👕 Obtener camisetas con promedio
app.get('/camisetas', async (req, res) => {
  const camisetas = await Camiseta.find();
  const conPromedio = camisetas.map(c => {
    const total = c.valoraciones.reduce((acc, v) => acc + v.estrellas, 0);
    const promedio = c.valoraciones.length ? total / c.valoraciones.length : 0;
    return {
      ...c.toObject(),
      promedioEstrellas: promedio
    };
  });
  res.json(conPromedio);
});

// 👕 Obtener una camiseta por ID
app.get('/camisetas/:id', async (req, res) => {
  try {
    const camiseta = await Camiseta.findById(req.params.id);
    if (!camiseta) {
      return res.status(404).json({ mensaje: 'Producto no encontrado' });
    }

    const total = camiseta.valoraciones.reduce((acc, v) => acc + v.estrellas, 0);
    const promedio = camiseta.valoraciones.length ? total / camiseta.valoraciones.length : 0;

    res.json({
      ...camiseta.toObject(),
      promedioEstrellas: promedio
    });
  } catch (err) {
    console.error('Error al buscar el producto:', err);
    res.status(500).json({ mensaje: 'Error interno del servidor' });
  }
});

// ✏️ Editar camiseta
app.put('/camisetas/:id', authMiddleware, esAdmin, uploadImagenesCamiseta.array('imagenes', 8), async (req, res) => {
  try {
    const body = req.body || {};
    const actual = await Camiseta.findById(req.params.id);
    if (!actual) {
      await borrarSubidasFallidas(req.files);
      return res.status(404).json({ mensaje: 'Producto no encontrado' });
    }
    const tipoCamiseta = body.tipoCamiseta === undefined
      ? actual.tipoCamiseta || 'otra'
      : String(body.tipoCamiseta).trim().slice(0, 80);
    if (!tipoCamiseta) {
      await borrarSubidasFallidas(req.files);
      return res.status(400).json({ mensaje: 'El tipo de camiseta no es válido.' });
    }
    const nombre = body.nombre === undefined
      ? actual.nombre
      : String(body.nombre).trim();
    const categoriaProducto = body.categoriaProducto === undefined
      ? actual.categoriaProducto || 'camiseta-futbol'
      : String(body.categoriaProducto).trim().slice(0, 60);
    const marca = body.marca === undefined ? (actual.marca || '') : String(body.marca).trim();
    const equipo = body.equipo === undefined ? (actual.equipo || '') : String(body.equipo).trim();
    const proveedorId = body.proveedor === undefined ? String(actual.proveedor || '') : String(body.proveedor || '').trim();
    const codigoProveedor = body.codigoProveedor === undefined ? (actual.codigoProveedor || '') : String(body.codigoProveedor).trim().replace(/\s+/g, '-').slice(0, 80);
    const costoCompra = body.costoCompra === undefined ? Number(actual.costoCompra || 0) : (body.costoCompra === '' ? 0 : Number(body.costoCompra));
    const monedaCosto = body.monedaCosto === undefined ? (actual.monedaCosto || 'ARS') : String(body.monedaCosto).toUpperCase();
    const precio = body.precio === undefined ? actual.precio : Number(body.precio);
    const tallesNormalizados = body.talles === undefined ? actual.talles : normalizarLista(body.talles).map((talle) => talle.toUpperCase());
    const colores = body.colores === undefined ? (actual.colores || []) : normalizarColores(body.colores);
    const filasStockRecibidas = body.stockPorTalle === undefined ? actual.stockPorTalle : normalizarStockPorTalle(body.stockPorTalle);
    const stockPorTalle = filasStockRecibidas?.map((fila) => ({
      talle: String(fila.talle || '').trim().toUpperCase(),
      color: String(fila.color || '').trim().replace(/\s+/g, ' ').slice(0, 40),
      sku: String(fila.sku || '').trim() || skuVarianteAutomatico(actual._id, fila.talle, fila.color),
      stock: Number(fila.stock),
    }));
    const stock = stockPorTalle?.length
      ? stockPorTalle.reduce((total, fila) => total + fila.stock, 0)
      : (body.stock === undefined ? actual.stock : Number(body.stock));
    const stockMinimo = body.stockMinimo === undefined ? (actual.stockMinimo ?? 3) : Number(body.stockMinimo);
    const stockCritico = body.stockCritico === undefined ? (actual.stockCritico ?? 1) : Number(body.stockCritico);
    const stockAgotado = body.stockAgotado === undefined ? (actual.stockAgotado ?? 0) : Number(body.stockAgotado);
    if (precio !== undefined && (!Number.isFinite(Number(precio)) || Number(precio) <= 0)) {
      await borrarSubidasFallidas(req.files);
      return res.status(400).json({ mensaje: 'El precio debe ser mayor que cero.' });
    }
    if (!Number.isFinite(costoCompra) || costoCompra < 0 || !['ARS', 'USD'].includes(monedaCosto) || codigoProveedor.length > 80) {
      await borrarSubidasFallidas(req.files);
      return res.status(400).json({ mensaje: 'El costo y el código del proveedor no son válidos.' });
    }
    if (stock !== undefined && (!Number.isInteger(Number(stock)) || Number(stock) < 0)) {
      await borrarSubidasFallidas(req.files);
      return res.status(400).json({ mensaje: 'El stock debe ser un entero igual o mayor que cero.' });
    }
    if (!Number.isInteger(stockMinimo) || stockMinimo < 0 || stockMinimo > 1000) {
      await borrarSubidasFallidas(req.files);
      return res.status(400).json({ mensaje: 'El aviso de poco stock debe ser un entero entre 0 y 1000.' });
    }
    if (!Number.isInteger(stockCritico) || stockCritico < 0 || stockCritico > stockMinimo
      || !Number.isInteger(stockAgotado) || stockAgotado < 0 || stockAgotado > stockCritico) {
      await borrarSubidasFallidas(req.files);
      return res.status(400).json({ mensaje: 'Los avisos de stock deben cumplir: preventivo ≥ crítico ≥ agotado.' });
    }
    if (proveedorId && (!mongoose.isValidObjectId(proveedorId) || !(await Proveedor.exists({ _id: proveedorId })))) {
      await borrarSubidasFallidas(req.files);
      return res.status(400).json({ mensaje: 'El proveedor seleccionado no existe.' });
    }
    if (!nombre || !categoriaProducto || marca.length > 100 || equipo.length > 100) {
      await borrarSubidasFallidas(req.files);
      return res.status(400).json({ mensaje: 'Revisá el nombre, la categoría, la marca y el equipo.' });
    }
    if (new Set(tallesNormalizados).size !== tallesNormalizados.length) {
      await borrarSubidasFallidas(req.files);
      return res.status(400).json({ mensaje: 'Los talles o variantes no pueden repetirse.' });
    }
    if (stockPorTalle === null || (stockPorTalle.length && !variantesStockValidas(stockPorTalle, tallesNormalizados, colores))) {
      await borrarSubidasFallidas(req.files);
      return res.status(400).json({ mensaje: 'Indicá un stock entero para cada talle o variante, sin repetir.' });
    }
    const huboCambiosDeImagen = body.imagenesExistentes !== undefined || body.imagenes !== undefined
      || body.imagen !== undefined || (req.files || []).length > 0;
    const { imagenes, portada } = obtenerImagenesDelFormulario(req, actual);
    if (huboCambiosDeImagen && (!imagenes.length || imagenes.length > 8 || !portada)) {
      await borrarSubidasFallidas(req.files);
      return res.status(400).json({ mensaje: 'El producto debe conservar al menos una foto.' });
    }
    const descripcion = body.descripcion === undefined ? actual.descripcion : String(body.descripcion).trim();
    if (descripcion.length > 1200) {
      await borrarSubidasFallidas(req.files);
      return res.status(400).json({ mensaje: 'La descripción no puede superar los 1200 caracteres.' });
    }
    const novedad = body.novedad === undefined ? Boolean(actual.novedad) : normalizarBooleano(body.novedad);
    const categorias = body.categorias === undefined ? (actual.categorias || []) : normalizarCategorias(body.categorias);
    const temporada = body.temporada === undefined ? (actual.temporada || '') : String(body.temporada).trim();
    if (temporada.length > 32) {
      await borrarSubidasFallidas(req.files);
      return res.status(400).json({ mensaje: 'La temporada no puede superar los 32 caracteres.' });
    }
    const cambios = {
      nombre, categoriaProducto, tipoCamiseta, novedad, categorias, temporada, marca, equipo, proveedor: proveedorId || null, codigoProveedor, costoCompra, monedaCosto, precio, stock, stockMinimo, stockCritico, stockAgotado, talles: tallesNormalizados, colores, descripcion,
    };
    if (body.stockPorTalle !== undefined) cambios.stockPorTalle = stockPorTalle;
    if (huboCambiosDeImagen) {
      cambios.imagen = portada;
      cambios.imagenes = imagenes;
    }
    const inventarioPropuesto = { ...actual.toObject(), ...cambios };
    const movimientosInventario = crearMovimientosDeCambio({
      anterior: actual,
      nuevo: inventarioPropuesto,
      tipo: 'ajuste',
      motivo: String(body.motivoAjusteStock || 'Ajuste de stock desde la edición del producto').trim().slice(0, 200),
      usuario: req.usuarioId,
      usuarioEmail: req.usuarioEmail,
    });
    const movimientosGuardados = await insertarMovimientos(movimientosInventario);
    let actualizada;
    try {
      actualizada = await Camiseta.findByIdAndUpdate(req.params.id, cambios, { new: true, runValidators: true });
      if (!actualizada) throw new Error('El producto ya no existe.');
    } catch (error) {
      await eliminarMovimientos(movimientosGuardados);
      throw error;
    }
    res.json(actualizada);
  } catch (err) {
    await borrarSubidasFallidas(req.files);
    console.error('Error al actualizar producto:', err);
    res.status(500).json({ mensaje: 'Error al actualizar' });
  }
});

app.put('/camisetas/:id/stock', authMiddleware, esAdmin, async (req, res) => {
  try {
    const producto = await Camiseta.findById(req.params.id);
    if (!producto) return res.status(404).json({ mensaje: 'Producto no encontrado.' });
    const tipoMovimiento = req.body?.tipoMovimiento || 'ajuste';
    const motivo = String(req.body?.motivo || (tipoMovimiento === 'reposicion' ? 'Reposición de mercadería' : 'Ajuste manual de inventario')).trim();
    if (!['reposicion', 'ajuste'].includes(tipoMovimiento)) {
      return res.status(400).json({ mensaje: 'El tipo de movimiento no es válido.' });
    }
    if (!motivo || motivo.length > 200) {
      return res.status(400).json({ mensaje: 'Ingresá un motivo de hasta 200 caracteres.' });
    }
    const inventarioAnterior = producto.toObject();

    if ((producto.talles || []).length) {
      const filasRecibidas = normalizarStockPorTalle(req.body?.stockPorTalle);
      const filasCalculadas = filasRecibidas?.map((fila) => {
        const anterior = producto.stockPorTalle.find((item) => claveStockVariante(item.talle, item.color) === claveStockVariante(fila.talle, fila.color));
        const cantidad = fila.stock;
        return {
          ...fila,
          sku: fila.sku || anterior?.sku || skuVarianteAutomatico(producto._id, fila.talle, fila.color),
          stock: tipoMovimiento === 'reposicion' ? Number(anterior?.stock || 0) + cantidad : cantidad,
        };
      });
      if (!filasRecibidas || filasRecibidas.some((fila) => !Number.isInteger(fila.stock) || fila.stock < 0)
        || !filasCalculadas || !variantesStockValidas(filasCalculadas, producto.talles, producto.colores || [])) {
        return res.status(400).json({ mensaje: 'Ingresá talle, color, SKU único y stock para cada variante del producto.' });
      }
      if (tipoMovimiento === 'reposicion' && !filasRecibidas.some((fila) => fila.stock > 0)) {
        return res.status(400).json({ mensaje: 'Indicá al menos una unidad para registrar la reposición.' });
      }
      producto.stockPorTalle = filasCalculadas;
      producto.stock = filasCalculadas.reduce((total, fila) => total + fila.stock, 0);
    } else {
      const cantidad = Number(req.body?.stock);
      if (!Number.isInteger(cantidad) || cantidad < 0) return res.status(400).json({ mensaje: 'El stock debe ser un entero igual o mayor que cero.' });
      if (tipoMovimiento === 'reposicion' && cantidad < 1) return res.status(400).json({ mensaje: 'Indicá al menos una unidad para registrar la reposición.' });
      producto.stock = tipoMovimiento === 'reposicion' ? Number(producto.stock || 0) + cantidad : cantidad;
      producto.stockPorTalle = [];
    }

    const movimientosInventario = crearMovimientosDeCambio({
      anterior: inventarioAnterior,
      nuevo: producto,
      tipo: tipoMovimiento,
      motivo,
      usuario: req.usuarioId,
      usuarioEmail: req.usuarioEmail,
    });
    const movimientosGuardados = await insertarMovimientos(movimientosInventario);
    try {
      await producto.save();
    } catch (error) {
      await eliminarMovimientos(movimientosGuardados);
      throw error;
    }
    res.json(producto);
  } catch (error) {
    console.error('Error al actualizar inventario:', error);
    res.status(500).json({ mensaje: 'No se pudo actualizar el inventario.' });
  }
});

app.get('/stock/movimientos', authMiddleware, esAdmin, async (req, res) => {
  try {
    const limiteSolicitado = Number(req.query.limite || 100);
    const limite = Number.isInteger(limiteSolicitado) ? Math.min(Math.max(limiteSolicitado, 1), 250) : 100;
    const filtro = {};
    if (req.query.producto) {
      if (!mongoose.isValidObjectId(req.query.producto)) return res.status(400).json({ mensaje: 'El producto solicitado no es válido.' });
      filtro.producto = req.query.producto;
    }
    const movimientos = await MovimientoStock.find(filtro).sort({ fecha: -1, _id: -1 }).limit(limite).lean();
    res.json(movimientos);
  } catch (error) {
    console.error('Error al cargar movimientos de stock:', error);
    res.status(500).json({ mensaje: 'No se pudo cargar el historial de stock.' });
  }
});

// 🗑️ Eliminar camiseta
app.delete('/camisetas/:id', authMiddleware, esAdmin, async (req, res) => {
  try {
    await Camiseta.findByIdAndDelete(req.params.id);
    res.json({ mensaje: 'Producto eliminado' });
  } catch (err) {
    res.status(500).json({ mensaje: 'Error al eliminar' });
  }
});

// ⭐ Valorar camiseta
app.post('/camisetas/:id/valorar', authMiddleware, async (req, res) => {
  const { estrellas } = req.body;
  const camisetaId = req.params.id;
  const usuarioId = req.usuarioId;

  if (!Number.isInteger(estrellas) || estrellas < 1 || estrellas > 5) {
    return res.status(400).json({ mensaje: 'La valoración debe estar entre 1 y 5' });
  }

  try {
    const compraVerificada = await Orden.exists({
      usuario: usuarioId,
      'productos.camiseta': camisetaId,
      $or: [{ paymentId: { $exists: true, $ne: null } }, { paymentStatus: 'approved' }],
    });
    if (!compraVerificada) {
      return res.status(403).json({ mensaje: 'Solo pueden valorar quienes compraron este producto.' });
    }

    const camiseta = await Camiseta.findById(camisetaId);
    if (!camiseta) return res.status(404).json({ mensaje: 'Producto no encontrado' });

    const yaValoro = camiseta.valoraciones.find(v => v.usuario.toString() === usuarioId);
    if (yaValoro) {
      yaValoro.estrellas = estrellas;
    } else {
      camiseta.valoraciones.push({ usuario: usuarioId, estrellas });
    }

    await camiseta.save();
    res.json({ mensaje: 'Valoración registrada' });
  } catch (err) {
    res.status(500).json({ mensaje: 'Error al valorar' });
  }
});

// 🛒 Agregar al carrito
app.post('/carrito/agregar/:id', authMiddleware, async (req, res) => {
  try {
    const { talle, color, esPersonalizada, personalizacion, precioCalculado, cantidad } = req.body;

    let carrito = await Carrito.findOne({ usuario: req.usuarioId });
    if (!carrito) {
      carrito = new Carrito({ usuario: req.usuarioId, productos: [] });
    }

    if (esPersonalizada) {
      carrito.productos.push({ 
        camiseta: undefined, 
        cantidad: cantidad || 1, 
        talle: talle || "Personalizado",
        esPersonalizada: true, 
        precioCalculado: precioCalculado,
        personalizacion: personalizacion
      });
    } else {
      let camisetaId = req.params.id;
      const camisetaDoc = await Camiseta.findById(camisetaId);
      if (!camisetaDoc) return res.status(404).json({ mensaje: 'Producto no encontrado' });
      const tallesDisponibles = camisetaDoc.talles || [];
      const coloresDisponibles = [...new Map([
        ...(camisetaDoc.colores || []),
        ...(camisetaDoc.stockPorTalle || []).map((fila) => fila.color).filter(Boolean),
      ].map((opcion) => [String(opcion).toLocaleLowerCase('es'), opcion])).values()];
      if (tallesDisponibles.length && (!talle || !tallesDisponibles.includes(talle))) {
        return res.status(400).json({ mensaje: 'Seleccioná un talle disponible.' });
      }
      if (coloresDisponibles.length && !coloresDisponibles.some((opcion) => opcion.toLocaleLowerCase('es') === String(color || '').trim().toLocaleLowerCase('es'))) {
        return res.status(400).json({ mensaje: 'Seleccioná un color disponible.' });
      }
      const talleNormalizado = tallesDisponibles.length ? talle : '';
      const colorNormalizado = coloresDisponibles.find((opcion) => opcion.toLocaleLowerCase('es') === String(color || '').trim().toLocaleLowerCase('es')) || '';
      const sku = skuParaVariante(camisetaDoc, talleNormalizado, colorNormalizado);
      const stockDisponible = stockDisponibleParaTalle(camisetaDoc, talleNormalizado, colorNormalizado);
      if (stockDisponible < 1) {
        return res.status(409).json({ mensaje: 'Este producto no tiene stock disponible.' });
      }

      const existente = carrito.productos.find(p =>
        p.camiseta && p.camiseta.equals(camisetaId) && (p.talle || '') === talleNormalizado
        && (p.color || '').toLocaleLowerCase('es') === colorNormalizado.toLocaleLowerCase('es') && !p.esPersonalizada
      );

      if (existente) {
        if (existente.cantidad >= stockDisponible) {
          return res.status(409).json({ mensaje: 'No hay más unidades disponibles de esta variante.' });
        }
        existente.cantidad += 1;
      } else {
        carrito.productos.push({ camiseta: camisetaId, cantidad: 1, talle: talleNormalizado, color: colorNormalizado, sku });
      }
    }

    await carrito.save();
    res.json({ mensaje: 'Producto agregado al carrito con éxito' });
  } catch (err) {
    console.error("Error al agregar al carrito:", err);
    res.status(500).json({ mensaje: 'Error al agregar al carrito' });
  }
});

// ➕ Agregar camiseta personalizada al carrito
app.post('/carrito/agregar-personalizado', authMiddleware, async (req, res) => {
  try {
    const { talle, personalizacion, detallesCustom = [], incluyeSponsors = false, prendasPersonalizadas = [] } = req.body;
    const nombrePedido = String(req.body?.nombrePedido || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!Array.isArray(detallesCustom) || detallesCustom.length < 1 || detallesCustom.length > 30) {
      return res.status(400).json({ mensaje: 'El diseño debe incluir entre 1 y 30 camisetas.' });
    }
    if (!Array.isArray(prendasPersonalizadas) || prendasPersonalizadas.length > 2) {
      return res.status(400).json({ mensaje: 'El conjunto admite pantalón y medias personalizados.' });
    }
    const tallesPermitidos = new Set(['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL']);
    if (detallesCustom.some((jugador) => !tallesPermitidos.has(String(jugador.talle || '').toUpperCase()))) {
      return res.status(400).json({ mensaje: 'Uno de los talles del diseño no es válido.' });
    }

    const configuracionCatalogo = await ConfiguracionCatalogo.findOne({ clave: 'catalogo' }).select('preciosPersonalizacion').lean();
    const preciosConfigurados = configuracionCatalogo?.preciosPersonalizacion || {};
    const tiposPrenda = new Set();
    const patronesPermitidos = new Set(['liso', 'bastones', 'franja', 'banda', 'mitad', 'cuadros', 'zigzag', 'degradado']);
    const prendasNormalizadas = [];
    for (const prenda of prendasPersonalizadas) {
      const tipo = String(prenda?.tipo || '').trim().toLocaleLowerCase('es');
      if (!['pantalones', 'medias'].includes(tipo) || tiposPrenda.has(tipo)) {
        return res.status(400).json({ mensaje: 'Revisá las prendas personalizadas seleccionadas.' });
      }
      tiposPrenda.add(tipo);
      const precioUnitario = Number(preciosConfigurados[tipo] || 0);
      if (!Number.isFinite(precioUnitario) || precioUnitario <= 0) {
        return res.status(409).json({ mensaje: `El precio de ${tipo} todavía no está configurado en Administración.` });
      }
      const talles = Array.isArray(prenda.talles) ? prenda.talles.map((valor) => String(valor || '').trim().toUpperCase()) : [];
      if (talles.length !== detallesCustom.length || talles.some((valor) => !tallesPermitidos.has(valor))) {
        return res.status(400).json({ mensaje: `Seleccioná un talle válido de ${tipo} para cada integrante.` });
      }
      const colorPrincipal = String(prenda.colorPrincipal || '').trim();
      const colorSecundario = String(prenda.colorSecundario || '').trim();
      if (!/^#[0-9a-f]{6}$/i.test(colorPrincipal) || !/^#[0-9a-f]{6}$/i.test(colorSecundario)) {
        return res.status(400).json({ mensaje: `Los colores de ${tipo} no son válidos.` });
      }
      const patron = String(prenda.patron || 'liso').trim().toLocaleLowerCase('es');
      if (!patronesPermitidos.has(patron)) return res.status(400).json({ mensaje: `El diseño de ${tipo} no es válido.` });
      prendasNormalizadas.push({ tipo, precioUnitario, colorPrincipal, colorSecundario, patron, talles });
    }

    const cotizacion = calcularPrecioPersonalizado({
      detallesCustom,
      incluyeSponsors: Boolean(incluyeSponsors),
      personalizacion,
      prendasPersonalizadas: prendasNormalizadas,
      precios: preciosConfigurados,
    });
    const precioCalculado = cotizacion.total;

    let carrito = await Carrito.findOne({ usuario: req.usuarioId });
    if (!carrito) {
      carrito = new Carrito({ usuario: req.usuarioId, productos: [] });
    }

    const grupoPedidoId = new mongoose.Types.ObjectId().toString();
    const equipacion = {
      nombrePedido,
      prendasPersonalizadas: prendasNormalizadas,
    };

    carrito.productos.push({
      camiseta: undefined, 
      cantidad: detallesCustom.length,
      talle: talle || "Personalizado",
      esPersonalizada: true,
      precioCalculado,
      precioUnitarioCalculado: cotizacion.precioUnitarioConjunto,
      descuentoPorVolumen: cotizacion.descuentoPorVolumen,
      incluyeSponsors: Boolean(incluyeSponsors),
      nombrePedido,
      grupoPedidoId,
      personalizacion: { ...(personalizacion || {}), equipacion },
      detallesCustom
    });

    await carrito.save();
    res.json({
      mensaje: 'Diseño personalizado agregado al carrito.',
      precioCalculado,
      precioUnitarioCalculado: cotizacion.precioUnitarioConjunto,
      desglosePrecio: cotizacion,
    });
  } catch (err) {
    console.error("Error al agregar personalizada al carrito:", err);
    res.status(500).json({ mensaje: 'Error al agregar la camiseta personalizada' });
  }
});

// 🛒 Ver carrito
app.get('/carrito', authMiddleware, async (req, res) => {
  try {
    const carrito = await Carrito.findOne({ usuario: req.usuarioId }).populate('productos.camiseta');

    if (!carrito) return res.json([]);

    const productosValidos = carrito.productos.filter(p => 
      p.camiseta !== null || p.esPersonalizada === true
    );

    if (productosValidos.length !== carrito.productos.length) {
      carrito.productos = productosValidos;
      await carrito.save();
    }
    const tienePersonalizados = productosValidos.some((producto) => producto.esPersonalizada);
    const preciosGuardados = tienePersonalizados
      ? (await ConfiguracionCatalogo.findOne({ clave: 'catalogo' }).select('preciosPersonalizacion').lean())?.preciosPersonalizacion || {}
      : {};
    const preciosVigentes = { ...PRECIOS_PERSONALIZACION_DEFAULT, ...preciosGuardados };
    res.json(productosValidos.map((producto) => {
      if (!producto.esPersonalizada) return producto;
      const item = producto.toObject();
      const prendas = (item.personalizacion?.equipacion?.prendasPersonalizadas || []).map((prenda) => ({
        ...prenda,
        precioUnitario: Number(preciosVigentes[prenda.tipo] ?? prenda.precioUnitario) || 0,
      }));
      const cotizacion = calcularPrecioPersonalizado({
        detallesCustom: item.detallesCustom || [],
        incluyeSponsors: Boolean(item.incluyeSponsors),
        personalizacion: item.personalizacion,
        prendasPersonalizadas: prendas,
        precios: preciosVigentes,
      });
      item.personalizacion = item.personalizacion || {};
      item.personalizacion.equipacion = { ...(item.personalizacion.equipacion || {}), prendasPersonalizadas: prendas };
      item.precioCalculado = cotizacion.total;
      item.precioUnitarioCalculado = cotizacion.precioUnitarioConjunto;
      item.descuentoPorVolumen = cotizacion.descuentoPorVolumen;
      return item;
    }));
  } catch (err) {
    console.error('Error al obtener el carrito:', err);
    res.status(500).json({ mensaje: 'Error al obtener el carrito' });
  }
});

// ❌ Eliminar del carrito
app.delete('/carrito/eliminar/:id', authMiddleware, async (req, res) => {
  try {
    const carrito = await Carrito.findOne({ usuario: req.usuarioId });
    if (!carrito) return res.status(404).json({ mensaje: 'Carrito no encontrado' });

    const idAEliminar = req.params.id;

    carrito.productos = carrito.productos.filter(p => {
      const coincideSubdoc = p._id && p._id.toString() === idAEliminar;
      const coincideCamiseta = p.camiseta && p.camiseta.toString() === idAEliminar;
      return !coincideSubdoc && !coincideCamiseta;
    });

    await carrito.save();
    res.json({ mensaje: 'Producto eliminado del carrito' });
  } catch (err) {
    console.error("Error al eliminar del carrito:", err);
    res.status(500).json({ mensaje: 'Error al eliminar el producto' });
  }
});

app.patch('/carrito/item/:id', authMiddleware, async (req, res) => {
  try {
    const cantidad = Number(req.body.cantidad);
    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 20) {
      return res.status(400).json({ mensaje: 'La cantidad debe estar entre 1 y 20.' });
    }
    const carrito = await Carrito.findOne({ usuario: req.usuarioId }).populate('productos.camiseta');
    const item = carrito?.productos.id(req.params.id);
    if (!item) return res.status(404).json({ mensaje: 'Producto no encontrado en el carrito.' });
    if (item.esPersonalizada) {
      return res.status(400).json({ mensaje: 'Para cambiar las unidades de un diseño personalizado, editá el diseño.' });
    }
    const stockDisponible = item.camiseta ? stockDisponibleParaTalle(item.camiseta, item.talle || '', item.color || '') : 0;
    if (!item.camiseta || cantidad > stockDisponible) {
      return res.status(409).json({ mensaje: 'La cantidad supera el stock disponible.' });
    }
    item.cantidad = cantidad;
    await carrito.save();
    res.json({ mensaje: 'Cantidad actualizada' });
  } catch (error) {
    console.error('Error al actualizar cantidad del carrito:', error);
    res.status(500).json({ mensaje: 'No se pudo actualizar la cantidad.' });
  }
});

// 🛍️ Finalizar compra
app.post('/comprar', authMiddleware, async (req, res) => {
  return res.status(410).json({
    mensaje: 'Este flujo ya no está disponible. Iniciá el pago mediante Mercado Pago para registrar una compra.',
  });
});

// 📄 Ver historial de órdenes
app.get('/ordenes', authMiddleware, async (req, res) => {
  try {
    const ordenes = await Orden.find({
      usuario: req.usuarioId,
      $or: [{ paymentStatus: 'approved' }, { paymentId: { $exists: true, $ne: null } }],
    })
      .populate('productos.camiseta')
      .sort({ fecha: -1 });

    res.json(ordenes);
  } catch (err) {
    res.status(500).json({ mensaje: 'Error al obtener el historial' });
  }
});

// ✅ Actualizar perfil
app.put('/perfil', authMiddleware, async (req, res) => {
  try {
    const { nombre, email, password, foto } = req.body;

    const usuario = await Usuario.findById(req.usuarioId);
    if (!usuario) return res.status(404).json({ mensaje: "Usuario no encontrado" });

    if (nombre && nombre.trim() !== "") usuario.nombre = nombre.trim();

    if (email && email.trim().toLowerCase() !== usuario.email) {
      const emailNormalizado = email.trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(emailNormalizado)) return res.status(400).json({ mensaje: 'El correo no es válido.' });
      const existe = await Usuario.findOne({ email: emailNormalizado });
      if (existe) return res.status(400).json({ mensaje: "El email ya está en uso" });
      usuario.email = emailNormalizado;
    }

    if (password && password.trim() !== "") {
      if (password.length < 8) return res.status(400).json({ mensaje: 'La contraseña debe tener al menos 8 caracteres.' });
      usuario.password = password;
    }
    if (foto) usuario.foto = foto;
    if (req.body.direccionEnvio !== undefined) {
      const resultadoDireccion = normalizarDireccionEnvio(req.body.direccionEnvio);
      if (resultadoDireccion.error) return res.status(400).json({ mensaje: resultadoDireccion.error });
      usuario.direccionEnvio = resultadoDireccion.direccion;
    }

    await usuario.save();

    res.json({
      mensaje: "Perfil actualizado correctamente",
      usuario: {
        id: usuario._id,
        nombre: usuario.nombre,
        email: usuario.email,
        rol: usuario.rol,
        foto: usuario.foto,
        direccionEnvio: usuario.direccionEnvio,
      },
    });
  } catch (error) {
    console.error("Error al actualizar perfil:", error);
    res.status(500).json({ mensaje: "Error del servidor al actualizar perfil" });
  }
});

// 📸 Obtener perfil
app.get('/perfil', authMiddleware, async (req, res) => {
  try {
    const usuario = await Usuario.findById(req.usuarioId).select('nombre email rol foto direccionEnvio favoritos createdAt');
    if (!usuario) return res.status(404).json({ mensaje: "Usuario no encontrado" });
    res.json(usuario);
  } catch (error) {
    console.error("Error al obtener perfil:", error);
    res.status(500).json({ mensaje: "Error al obtener perfil" });
  }
});

// ➕/➖ Agregar o quitar camiseta de favoritos
app.put('/favoritos/:id', authMiddleware, async (req, res) => {
  try {
    const camisetaId = req.params.id;
    const usuario = await Usuario.findById(req.usuarioId);

    if (!usuario) return res.status(404).json({ mensaje: 'Usuario no encontrado' });

    const index = usuario.favoritos.indexOf(camisetaId);
    if (index === -1) {
      usuario.favoritos.push(camisetaId);
    } else {
      usuario.favoritos.splice(index, 1);
    }

    await usuario.save();
    res.json({ favoritos: usuario.favoritos, mensaje: 'Favoritos actualizados' });
  } catch (error) {
    console.error('Error al actualizar favoritos:', error);
    res.status(500).json({ mensaje: 'Error interno del servidor' });
  }
});

// 📄 Obtener camisetas favoritas
app.get('/favoritos', authMiddleware, async (req, res) => {
  try {
    const usuario = await Usuario.findById(req.usuarioId).populate('favoritos');
    if (!usuario) return res.status(404).json({ mensaje: 'Usuario no encontrado' });

    res.json(usuario.favoritos);
  } catch (err) {
    res.status(500).json({ mensaje: 'Error al obtener favoritos' });
  }
});

// 📸 Subir foto de perfil
app.post('/subir-foto', authMiddleware, upload.single('foto'), (req, res) => {
  if (!req.file) return res.status(400).json({ mensaje: "No se subió ninguna imagen" });
  res.json({ url: urlImagenSubida(req.file) });
});

// ✉️ Consulta pública del formulario de contacto
app.post('/contacto', limitarContacto, async (req, res) => {
  const nombre = String(req.body?.nombre || '').replace(/[\r\n]+/g, ' ').trim();
  const email = String(req.body?.email || '').trim();
  const mensaje = String(req.body?.mensaje || '').trim();
  if (nombre.length < 2 || nombre.length > 100) {
    return res.status(400).json({ mensaje: 'Ingresá un nombre de entre 2 y 100 caracteres.' });
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ mensaje: 'Ingresá un correo electrónico válido.' });
  }
  if (mensaje.length < 10 || mensaje.length > 3000) {
    return res.status(400).json({ mensaje: 'El mensaje debe tener entre 10 y 3000 caracteres.' });
  }
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    return res.status(503).json({ mensaje: 'El envío de correo no está configurado. Configurá EMAIL_USER y EMAIL_PASS en el backend.' });
  }

  try {
    await transporter.sendMail({
      from: `"ALBIGOL · Contacto" <${process.env.EMAIL_USER}>`,
      to: process.env.EMAIL_USER,
      replyTo: { name: nombre, address: email },
      subject: `Nueva consulta desde ALBIGOL: ${nombre}`,
      text: `Nombre: ${nombre}\nCorreo: ${email}\n\nConsulta:\n${mensaje}`,
    });
    res.status(200).json({ mensaje: 'Tu consulta fue enviada correctamente.' });
  } catch (error) {
    const errorAutenticacionGmail = error?.code === 'EAUTH'
      || Number(error?.responseCode) === 535
      || /535-5\.7\.8/i.test(error?.message || '');

    if (errorAutenticacionGmail) {
      console.error('No se pudo enviar el mensaje de contacto: Gmail rechazó las credenciales SMTP (EAUTH/535). Revisá EMAIL_USER y EMAIL_PASS.');
      return res.status(502).json({ mensaje: 'Gmail rechazó el acceso al correo de contacto. Revisá EMAIL_USER y configurá EMAIL_PASS con una contraseña de aplicación de Google; luego reiniciá el backend.' });
    }

    console.error('No se pudo enviar el mensaje de contacto:', error.message);
    res.status(502).json({ mensaje: 'No pudimos enviar el correo en este momento. Intentá nuevamente más tarde.' });
  }
});

// GET /ordenes-admin (solo admin)
app.get('/ordenes-admin', authMiddleware, esAdmin, async (req, res) => {
  const ordenes = await Orden.find({ $or: [{ paymentStatus: 'approved' }, { paymentId: { $exists: true, $ne: null } }] })
    .populate("usuario", "nombre email")
    .populate("productos.camiseta")
    .sort({ fecha: -1 });
  res.json(ordenes);
});

// ✉️ Actualizar estado de una orden (solo admin, con envío de correo HTML)
app.put('/ordenes/:id', authMiddleware, esAdmin, async (req, res) => {
  try {
    const { estado } = req.body;
    if (!['Pendiente', 'Enviado', 'Entregado'].includes(estado)) {
      return res.status(400).json({ mensaje: 'Estado de entrega inválido.' });
    }

    const orden = await Orden.findById(req.params.id)
      .populate("usuario")
      .populate("productos.camiseta");
      
    if (!orden) return res.status(404).json({ mensaje: "Orden no encontrada" });
    if (orden.paymentStatus === 'refunded' || (orden.paymentStatus !== 'approved' && !orden.paymentId)) {
      return res.status(409).json({ mensaje: 'Solo se puede avanzar una orden con pago aprobado y sin reembolso.' });
    }

    if (!orden.usuario || !orden.usuario.email) {
      return res.status(400).json({ mensaje: "El usuario de esta orden no tiene correo electrónico registrado." });
    }

    if (orden.estado === estado) return res.json({ mensaje: 'El pedido ya tenía ese estado.', correoEnviado: false });

    orden.estado = estado;
    await orden.save();
    await notificarCambioEstadoPedido(orden);

    const correoActualizacion = crearEmailActualizacionEntrega(orden.usuario, orden);
    const mailOptions = {
      from: `"ALBIGOL" <${process.env.EMAIL_USER}>`,
      to: orden.usuario.email,
      subject: correoActualizacion.subject,
      html: correoActualizacion.html,
      text: correoActualizacion.text,
    };

    let correoEnviado = false;
    if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
      try {
        await transporter.sendMail(mailOptions);
        correoEnviado = true;
      } catch (err) {
        console.error("❌ Error al enviar el correo:", err);
      }
    }

    res.json({ mensaje: correoEnviado ? 'Pedido actualizado y correo enviado.' : 'Pedido actualizado. La notificación quedó guardada en la cuenta; el correo no está configurado o no se pudo enviar.', correoEnviado });
  } catch (error) {
    console.error("💥 Error general al actualizar la orden:", error);
    res.status(500).json({ mensaje: "Error interno del servidor al actualizar la orden." });
  }
});

// ✅ Obtener todos los usuarios (solo admin)
app.get('/usuarios-admin', authMiddleware, esAdmin, async (req, res) => {
  try {
    const usuarios = await Usuario.find().select("-password").sort({ createdAt: -1 });
    res.json(usuarios);
  } catch (error) {
    res.status(500).json({ mensaje: "Error del servidor al obtener usuarios" });
  }
});

// ✅ Actualizar rol de un usuario
app.put('/usuarios/:id/rol', authMiddleware, esAdmin, async (req, res) => {
  try {
    const { rol } = req.body;
    if (!['user', 'admin'].includes(rol)) return res.status(400).json({ mensaje: 'Rol inválido.' });
    if (String(req.usuarioId) === String(req.params.id) && rol !== 'admin') {
      return res.status(400).json({ mensaje: 'No podés quitarte tu propio acceso de administrador.' });
    }
    const usuarioActualizado = await Usuario.findByIdAndUpdate(
      req.params.id,
      { rol },
      { new: true }
    ).select("-password");

    res.json(usuarioActualizado);
  } catch (error) {
    res.status(500).json({ mensaje: "Error al cambiar rol" });
  }
});

// ✅ Eliminar usuario
app.delete('/usuarios/:id', authMiddleware, esAdmin, async (req, res) => {
  try {
    if (String(req.usuarioId) === String(req.params.id)) {
      return res.status(400).json({ mensaje: 'No podés eliminar tu propio usuario administrador.' });
    }
    if (await Orden.exists({ usuario: req.params.id })) {
      return res.status(409).json({ mensaje: 'No se puede eliminar un usuario que tiene compras registradas.' });
    }
    await Usuario.findByIdAndDelete(req.params.id);
    res.json({ mensaje: "Usuario eliminado correctamente" });
  } catch (error) {
    res.status(500).json({ mensaje: "Error al eliminar usuario" });
  }
});

// 🛠️ Recalcular totales
app.post('/admin/recalcular-totales', authMiddleware, esAdmin, async (req, res) => {
  return res.status(410).json({ mensaje: 'Los totales se guardan como comprobante histórico y no se recalculan con precios actuales.' });
});

// 🔑 Olvidé mi contraseña
app.post('/auth/forgot-password', limitarRecuperacion, async (req, res) => {
  try {
    if (!process.env.JWT_SECRET) return res.status(503).json({ mensaje: 'La recuperación no está configurada.' });
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!email) return res.status(400).json({ mensaje: 'Ingresá un correo válido.' });
    const usuario = await Usuario.findOne({ email });
    if (!usuario) return res.json({ mensaje: 'Si el correo está registrado, te enviaremos un enlace para recuperar la cuenta.' });

    const token = jwt.sign({ id: usuario._id, purpose: 'password-reset' }, process.env.JWT_SECRET, { expiresIn: "15m" });
    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
    const enlace = `${frontendUrl}/reset-password/${token}`;

    await transporter.sendMail({
      from: `"ALBIGOL" <${process.env.EMAIL_USER}>`,
      to: usuario.email,
      subject: "🔑 Recuperación de contraseña - ALBIGOL",
      text: `Hola ${usuario.nombre || 'cliente'}, usá este enlace para restablecer tu contraseña dentro de los próximos 15 minutos: ${enlace}`
    });

    res.json({ mensaje: 'Si el correo está registrado, te enviaremos un enlace para recuperar la cuenta.' });
  } catch (error) {
    console.error('Error al solicitar recuperación:', error);
    res.status(500).json({ mensaje: "Error interno del servidor" });
  }
});

// 🔑 Resetear contraseña
app.post("/auth/reset-password/:token", limitarRecuperacion, async (req, res) => {
  try {
    const password = String(req.body.password || '');
    if (password.length < 8) return res.status(400).json({ mensaje: 'La contraseña debe tener al menos 8 caracteres.' });
    if (!process.env.JWT_SECRET) return res.status(503).json({ mensaje: 'La autenticación no está configurada.' });
    const payload = jwt.verify(req.params.token, process.env.JWT_SECRET);
    if (payload.purpose !== 'password-reset' || !payload.id) {
      return res.status(400).json({ mensaje: 'Token de recuperación inválido o vencido.' });
    }
    const user = await Usuario.findById(payload.id).select('+password');

    if (!user) return res.status(400).json({ mensaje: "Token inválido o vencido" });

    user.password = password;
    await user.save();

    res.json({ mensaje: "Contraseña actualizada correctamente" });
  } catch (e) {
    res.status(400).json({ mensaje: "Token inválido o vencido" });
  }
});

// 🌐 Login con Google
app.post("/auth/google-login", limitarAcceso, async (req, res) => {
  try {
    const { token } = req.body;
    if (!token || !process.env.JWT_SECRET) return res.status(400).json({ mensaje: 'No se pudo verificar la sesión.' });
    const decoded = await admin.auth().verifyIdToken(token);
    const { email, name, picture, uid } = decoded;
    if (!email || !decoded.email_verified) return res.status(401).json({ mensaje: 'La cuenta de Google no tiene un correo verificado.' });

    let usuario = await Usuario.findOne({ email });
    if (!usuario) {
      usuario = new Usuario({
        nombre: name,
        email,
        foto: picture,
        googleId: uid,
      });
      await usuario.save();
    } else if (!usuario.googleId) {
      usuario.googleId = uid;
      await usuario.save();
    }

    const jwtToken = jwt.sign({ id: usuario._id, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol }, process.env.JWT_SECRET, { expiresIn: "7d" });
    res.json({ mensaje: "Inicio de sesión con Google exitoso", token: jwtToken, usuario: {
      id: usuario._id, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol, foto: usuario.foto,
    } });
  } catch (error) {
    res.status(401).json({ mensaje: "Error en login con Google" });
  }
});

// 🟢 Validar cupón
app.post('/cupones/validar', limitarCupon, authMiddleware, async (req, res) => {
  try {
    const codigo = String(req.body.codigo || '').trim().toUpperCase();
    const cupon = await Cupon.findOne({ codigo, activo: true });

    if (!cupon) return res.status(404).json({ mensaje: "Cupón no válido" });
    if (cupon.fechaExpiracion && new Date() > cupon.fechaExpiracion) return res.status(400).json({ mensaje: "El cupón ha expirado" });
    if (cupon.usuario && String(cupon.usuario) !== String(req.usuarioId)) return res.status(403).json({ mensaje: 'Este cupón pertenece a otra cuenta.' });
    if (cupon.tipo === 'fidelidad' && cupon.canjeadaEn) return res.status(400).json({ mensaje: 'Este cupón de recompensa ya fue utilizado.' });

    res.json({ descuento: cupon.descuento, mensaje: "Cupón válido" });
  } catch (error) {
    res.status(500).json({ mensaje: "Error al validar cupón" });
  }
});

// 🤖 RUTA DEL CHATBOT CON IA
const PROMPT_SISTEMA_ALBIGOL = `
Sos "AlbiBot", el asistente oficial de atención al cliente de la tienda ALBIGOL (indumentaria y artículos deportivos en Argentina).
Respondé siempre de forma amable, clara, concisa y con un sutil toque futbolero argentino.

Información clave de ALBIGOL:
- El catálogo incluye camisetas de fútbol y personalizadas, botines, medias de fútbol, pantalones, indumentaria, accesorios, equipamiento y otros artículos deportivos que se hayan publicado. Aclarà que la disponibilidad puede variar.
- En cada producto se pueden consultar fotos, descripción, precio, talles, colores y stock publicado. Recomendá abrir la ficha y elegir una variante disponible antes de agregarla al carrito. No inventes precios ni existencia.
- No recibís el catálogo ni el stock en tiempo real en esta conversación: para una consulta sobre un producto concreto, pedí que revisen la ficha vigente en la tienda y no afirmes disponibilidad específica.
- En camisetas pueden aparecer opciones de equipo y marca, modelos titular, suplente, arquero u otros tipos cargados, además de colecciones como retro, manga larga, edición especial y temporadas. La oferta concreta depende de lo que muestre el catálogo.
- El personalizador permite armar camisetas individuales o pedidos para equipo, elegir patrón y colores, agregar escudo y sponsors, y configurar nombres y números con distintas tipografías. En los pedidos para equipo se pueden cargar integrantes, sus talles y marcar arqueros; también se pueden sumar pantalón y medias personalizados. El visor 3D permite girar el uniforme. El borrador se guarda en el navegador para retomarlo después. No ofrece cambio de cuello ni descarga de PNG. Guiá al cliente a la opción “Personalizar” del menú.
- Si ya compró un diseño personalizado, puede volver a agregarlo al carrito desde “Mis compras”. El chatbot no ve datos de cuentas, órdenes ni solicitudes particulares; orientá al cliente a consultar su cuenta para ver información específica de sus compras.
- Para solicitar un cambio, una devolución o ayuda con un producto, guiá al cliente a iniciar sesión, abrir “Mis compras” y usar la opción disponible en el producto de la compra pagada. La solicitud queda pendiente de revisión y se sigue desde esa misma sección. No prometas aprobación, reembolso, plazos ni condiciones que no estén configurados; enviar una solicitud no ejecuta un reembolso.
- En pedidos de equipo del personalizador se calcula un descuento por cantidad: 10% desde 5 camisetas, 15% desde 10 y 20% desde 20. El total actualizado se muestra antes de agregar el diseño al carrito. No inventes promociones distintas.
- Para comprar, orientá al cliente a elegir el producto y sus variantes, agregarlo al carrito y revisar allí el pedido. En el carrito puede guardar la dirección y consultar el costo de envío por código postal; el checkout usa la tarifa configurada para esa zona y la suma antes de iniciar el pago con Mercado Pago. Si no hay una tarifa para su zona, derivá al WhatsApp. No inventes tarifas.
- No inventes descuentos, tiempos de producción, cobertura o costos de envío, cambios, ni medios de pago adicionales. El catálogo y el checkout muestran la información vigente; para datos que no figuren, derivá al WhatsApp de ALBIGOL.
- No compartas datos internos de administración, credenciales ni controles de inventario. Si preguntan por disponibilidad, respondé usando únicamente lo que está publicado en la tienda.

Si consulta por el estado de una solicitud de postventa, indicá que puede seguirla en “Mis compras”. Si no encuentra su compra, no puede ingresar o tiene un problema de pago, derivá cordialmente al WhatsApp 542645184793. El chatbot no puede consultar cuentas, órdenes ni solicitudes particulares.
`;

app.post('/api/chat', limitarChat, async (req, res) => {
  const respuestasDeError = {
    credenciales: 'AlbiBot no puede conectarse al servicio de respuestas en este momento. Escribinos por WhatsApp y te ayudamos.',
    limite: 'AlbiBot alcanzó el límite temporal de consultas. Escribinos por WhatsApp y te ayudamos.',
    modelo: 'AlbiBot está temporalmente fuera de servicio. Escribinos por WhatsApp y te ayudamos.',
    servicio: 'No pude generar una respuesta en este momento. Intentá nuevamente o escribinos por WhatsApp.',
  };
  const diagnosticarError = (error) => {
    const estado = Number(error?.status) || null;
    const detalle = String(error?.message || '').toLowerCase();

    if (estado === 429 || /resource_exhausted|quota|rate.?limit/.test(detalle)) return { categoria: 'limite', estado };
    if ([401, 403].includes(estado) || /api.?key|unauthorized|permission_denied|permission/.test(detalle)) return { categoria: 'credenciales', estado };
    if (estado === 404 || /model.*not found|not found.*model|unknown model/.test(detalle)) return { categoria: 'modelo', estado };
    return { categoria: 'servicio', estado };
  };

  try {
    const { mensaje } = req.body;

    if (!mensaje || typeof mensaje !== 'string' || !mensaje.trim()) {
      return res.json({ respuesta: "Por favor escribí una pregunta." });
    }
    if (mensaje.length > 4000) return res.status(413).json({ respuesta: 'El mensaje es demasiado largo.' });

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.error('[AlbiBot] Falta configurar GEMINI_API_KEY en el backend.');
      return res.status(503).json({ respuesta: respuestasDeError.credenciales });
    }

    const genAI = new GoogleGenAI({ apiKey });
    const modelos = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
    let ultimoError = null;

    for (const nombreModelo of modelos) {
      try {
        const resultado = await genAI.models.generateContent({
          model: nombreModelo,
          contents: mensaje.trim(),
          config: {
            systemInstruction: PROMPT_SISTEMA_ALBIGOL,
            maxOutputTokens: 400,
          },
        });
        const respuestaTexto = String(resultado.text || '').trim();
        if (respuestaTexto) return res.json({ respuesta: respuestaTexto });
        ultimoError = new Error('empty_model_response');
      } catch (error) {
        ultimoError = error;
        const diagnostico = diagnosticarError(error);
        console.error(`[AlbiBot] Falló ${nombreModelo}; categoría=${diagnostico.categoria}; estado=${diagnostico.estado ?? 'sin estado HTTP'}.`);

        // Una clave inválida o sin permisos afecta a todos los modelos; no hace falta reintentarlo.
        if (diagnostico.categoria === 'credenciales') break;
      }
    }

    const diagnosticoFinal = diagnosticarError(ultimoError);
    return res.status(503).json({ respuesta: respuestasDeError[diagnosticoFinal.categoria] || respuestasDeError.servicio });

  } catch (error) {
    const diagnostico = diagnosticarError(error);
    console.error(`[AlbiBot] Error interno; categoría=${diagnostico.categoria}; estado=${diagnostico.estado ?? 'sin estado HTTP'}.`);
    return res.status(503).json({ respuesta: respuestasDeError[diagnostico.categoria] || respuestasDeError.servicio });
  }
});

// Respuestas de error uniformes para cargas inválidas, cuerpos demasiado grandes y CORS.
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.status === 413 || error.type === 'entity.too.large' || error.code === 'LIMIT_FILE_SIZE'
    ? 413
    : error.status === 400 || error.type === 'entity.parse.failed' || error instanceof multer.MulterError || error.message?.includes('Solo se permiten imágenes')
      ? 400
      : error.message === 'Origen no permitido por CORS'
        ? 403
        : 500;
  const mensaje = status === 413
    ? 'El archivo o la solicitud supera el tamaño permitido.'
    : status === 400
      ? error.message || 'El archivo no cumple con los requisitos.'
      : status === 403
        ? 'Este origen no está habilitado para conectarse con la API.'
        : 'Ocurrió un error interno. Intentá nuevamente.';
  if (status === 500) console.error('Error no controlado en la API:', error);
  res.status(status).json({ mensaje });
});

// 🚀 Iniciar servidor
const puertoServidor = Number(process.env.PORT) || 3001;
app.listen(puertoServidor, '0.0.0.0', () => {
  console.log(`Servidor backend escuchando en el puerto ${puertoServidor}`);
});
