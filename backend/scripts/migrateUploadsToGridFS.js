const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
mongoose.set('autoIndex', false);
const { GRIDFS_BUCKET_NAME, obtenerBucketGridFS } = require('../services/gridfsStorage');
const modelosAplicacion = [
  require('../models/Camiseta'),
  require('../models/Usuario'),
  require('../models/Carrito'),
  require('../models/Checkout'),
  require('../models/Orden'),
];

const directorioUploads = path.join(__dirname, '..', 'uploads');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const coleccionesAplicacion = modelosAplicacion.map((modelo) => modelo.collection.name);
const tiposImagen = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const urlBaseApi = (process.env.PUBLIC_API_URL || process.env.BACKEND_PUBLIC_URL || 'http://localhost:3001').replace(/\/$/, '');

function nombreDesdeUrl(valor) {
  const coincidencia = String(valor || '').match(/\/uploads\/([^/?#]+)/i);
  if (!coincidencia) return null;
  try { return decodeURIComponent(coincidencia[1]); } catch { return coincidencia[1]; }
}

function recorrer(valor, visitar) {
  if (typeof valor === 'string') {
    visitar(valor);
    return;
  }
  if (!valor || typeof valor !== 'object' || valor instanceof Date || Buffer.isBuffer(valor)
    || valor._bsontype === 'ObjectId' || valor._bsontype === 'Binary' || valor._bsontype === 'Decimal128') return;
  if (Array.isArray(valor)) {
    valor.forEach((elemento) => recorrer(elemento, visitar));
    return;
  }
  Object.values(valor).forEach((elemento) => recorrer(elemento, visitar));
}

async function buscarDocumentosConUploads(db) {
  const documentos = [];
  const referencias = new Map();
  for (const nombreColeccion of coleccionesAplicacion) {
    const coleccion = db.collection(nombreColeccion);
    for await (const documento of coleccion.find({})) {
      const nombres = new Set();
      recorrer(documento, (valor) => {
        const nombre = nombreDesdeUrl(valor);
        if (nombre) nombres.add(nombre);
      });
      if (!nombres.size) continue;
      documentos.push({ coleccion, documento });
      for (const nombre of nombres) referencias.set(nombre, (referencias.get(nombre) || 0) + 1);
    }
  }
  return { documentos, referencias };
}

function reemplazarUrls(documento, idsPorNombre) {
  const actualizaciones = {};
  const reemplazar = (valor, ruta = '') => {
    if (typeof valor === 'string') {
      const nuevo = valor.replace(/\/uploads\/([^/?#]+)/gi, (urlOriginal, segmento) => {
        let nombre;
        try { nombre = decodeURIComponent(segmento); } catch { nombre = segmento; }
        const id = idsPorNombre.get(nombre);
        return id ? `${urlBaseApi}/media/${id}` : urlOriginal;
      });
      if (nuevo !== valor && ruta) actualizaciones[ruta] = nuevo;
      return;
    }
    if (!valor || typeof valor !== 'object' || valor instanceof Date || Buffer.isBuffer(valor)
      || valor._bsontype === 'ObjectId' || valor._bsontype === 'Binary' || valor._bsontype === 'Decimal128') return;
    if (Array.isArray(valor)) {
      valor.forEach((elemento, indice) => reemplazar(elemento, ruta ? `${ruta}.${indice}` : String(indice)));
      return;
    }
    for (const [clave, elemento] of Object.entries(valor)) {
      reemplazar(elemento, ruta ? `${ruta}.${clave}` : clave);
    }
  };
  reemplazar(documento);
  delete actualizaciones._id;
  return actualizaciones;
}

function subirArchivo(bucket, rutaArchivo, nombre, contentType) {
  return new Promise((resolve, reject) => {
    const carga = bucket.openUploadStream(nombre, {
      metadata: { contentType, source: 'legacy-upload-migration', legacyFilename: nombre },
    });
    const lectura = fs.createReadStream(rutaArchivo);
    lectura.once('error', reject);
    carga.once('error', reject);
    carga.once('finish', () => resolve(carga.id.toString()));
    lectura.pipe(carga);
  });
}

async function ejecutar() {
  if (!process.env.MONGO_URI) throw new Error('Falta MONGO_URI en el entorno del backend.');
  if (!fs.existsSync(directorioUploads)) throw new Error('No existe backend/uploads para migrar.');

  await mongoose.connect(process.env.MONGO_URI);
  try {
    const bucket = obtenerBucketGridFS(mongoose);
    const archivosLocales = (await fs.promises.readdir(directorioUploads, { withFileTypes: true }))
      .filter((entrada) => entrada.isFile() && tiposImagen[path.extname(entrada.name).toLowerCase()])
      .map((entrada) => ({ nombre: entrada.name, contentType: tiposImagen[path.extname(entrada.name).toLowerCase()] }));
    const { documentos, referencias } = await buscarDocumentosConUploads(mongoose.connection.db);
    const nombresFaltantes = [...referencias.keys()].filter((nombre) => !archivosLocales.some((archivo) => archivo.nombre === nombre));

    console.log(`Archivos locales compatibles: ${archivosLocales.length}`);
    console.log(`Documentos con rutas antiguas: ${documentos.length}`);
    console.log(`Archivos referenciados: ${referencias.size}`);
    if (nombresFaltantes.length) console.log(`Rutas cuyo archivo ya no está en backend/uploads: ${nombresFaltantes.length}`);

    if (!process.argv.includes('--apply')) {
      console.log('Modo de inspección: MongoDB no fue modificado. Para migrar, ejecutá npm run migrate:uploads -- --apply.');
      return;
    }

    const bucketNombresExistentes = await bucket.find({ 'metadata.legacyFilename': { $in: archivosLocales.map(({ nombre }) => nombre) } }).toArray();
    const idsPorNombre = new Map(bucketNombresExistentes.map((archivo) => [archivo.metadata.legacyFilename, archivo._id.toString()]));
    let archivosSubidos = 0;
    for (const archivo of archivosLocales) {
      if (idsPorNombre.has(archivo.nombre)) continue;
      const id = await subirArchivo(bucket, path.join(directorioUploads, archivo.nombre), archivo.nombre, archivo.contentType);
      idsPorNombre.set(archivo.nombre, id);
      archivosSubidos += 1;
    }

    let documentosActualizados = 0;
    for (const { coleccion, documento } of documentos) {
      const cambios = reemplazarUrls(documento, idsPorNombre);
      if (!Object.keys(cambios).length) continue;
      const resultado = await coleccion.updateOne({ _id: documento._id }, { $set: cambios });
      documentosActualizados += resultado.modifiedCount || 0;
    }

    console.log(`Imágenes copiadas a GridFS: ${archivosSubidos}`);
    console.log(`Documentos actualizados con URLs de MongoDB: ${documentosActualizados}`);
    console.log('Los archivos originales se conservaron en backend/uploads.');
  } finally {
    await mongoose.disconnect();
  }
}

ejecutar().catch(async (error) => {
  console.error('No se pudo migrar la biblioteca de imágenes:', error.message);
  await mongoose.disconnect().catch(() => {});
  process.exitCode = 1;
});
