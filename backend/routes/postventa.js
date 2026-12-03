const express = require('express');
const mongoose = require('mongoose');
const Orden = require('../models/Orden');
const Usuario = require('../models/Usuario');
const SolicitudPostventa = require('../models/SolicitudPostventa');
const authMiddleware = require('../middleware/authMiddleware');
const adminMiddleware = require('../middleware/adminMiddleware');
const crearLimitador = require('../middleware/rateLimit');
const transporter = require('../emailService');
const { notificarActualizacionPostventa } = require('../services/notificaciones');
const {
  crearEmailSolicitudRecibida,
  crearEmailActualizacionPostventa,
  crearEmailAvisoAdminPostventa,
} = require('../services/emailPlantillas');

const router = express.Router();
const limitarNuevaSolicitud = crearLimitador({ ventanaMs: 15 * 60 * 1000, maxSolicitudes: 8 });
const limitarMensajeCliente = crearLimitador({ ventanaMs: 15 * 60 * 1000, maxSolicitudes: 20 });
const TIPOS = new Set(['cambio', 'devolucion', 'problema']);
const MOTIVOS = new Set(['cambio_talle', 'producto_danado', 'pedido_incorrecto', 'no_era_lo_esperado', 'otro']);
const RESOLUCIONES = new Set(['sin_definir', 'cambio', 'reembolso', 'otra']);
const ESTADOS = new Set(['recibida', 'en_revision', 'esperando_cliente', 'aprobada', 'rechazada', 'resuelta']);
const TRANSICIONES = {
  recibida: new Set(['en_revision', 'esperando_cliente', 'aprobada', 'rechazada']),
  en_revision: new Set(['esperando_cliente', 'aprobada', 'rechazada', 'resuelta']),
  esperando_cliente: new Set(['en_revision', 'aprobada', 'rechazada']),
  aprobada: new Set(['resuelta']),
  rechazada: new Set(),
  resuelta: new Set(),
};

const normalizarTexto = (valor, maximo = 2000) => String(valor || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, maximo);

async function enviarCorreoSeguro(destinatario, plantilla) {
  if (!destinatario || !process.env.EMAIL_USER || !process.env.EMAIL_PASS) return false;
  try {
    await transporter.sendMail({
      from: `"ALBIGOL" <${process.env.EMAIL_USER}>`,
      to: destinatario,
      subject: plantilla.subject,
      html: plantilla.html,
      text: plantilla.text,
    });
    return true;
  } catch (error) {
    const respuesta = String(error.response || error.message || '');
    if (error.code === 'EAUTH' && /535|BadCredentials|Username and Password not accepted/i.test(respuesta)) {
      console.error('Gmail rechazó la autenticación del correo de postventa (535 5.7.8). Revisá EMAIL_USER y generá una contraseña de aplicación nueva para EMAIL_PASS. No se imprimieron credenciales.');
    } else {
      console.error('No se pudo enviar un correo de postventa:', error.message);
    }
    return false;
  }
}

function serializarParaCliente(solicitud) {
  const datos = solicitud.toObject ? solicitud.toObject() : solicitud;
  return {
    ...datos,
    eventos: (datos.eventos || []).filter((evento) => evento.visibleCliente),
  };
}

router.get('/mis-solicitudes', authMiddleware, async (req, res) => {
  try {
    const solicitudes = await SolicitudPostventa.find({ usuario: req.usuarioId }).sort({ createdAt: -1 }).lean();
    res.json(solicitudes.map(serializarParaCliente));
  } catch (error) {
    console.error('No se pudieron cargar las solicitudes de postventa:', error.message);
    res.status(500).json({ mensaje: 'No se pudieron cargar tus solicitudes.' });
  }
});

router.post('/', authMiddleware, limitarNuevaSolicitud, async (req, res) => {
  try {
    const ordenId = String(req.body?.ordenId || '');
    const itemOrdenId = String(req.body?.itemOrdenId || '');
    const tipo = String(req.body?.tipo || '');
    const motivo = String(req.body?.motivo || '');
    const descripcion = normalizarTexto(req.body?.descripcion);
    const cantidad = Number(req.body?.cantidad);

    if (!mongoose.isValidObjectId(ordenId) || !mongoose.isValidObjectId(itemOrdenId)) {
      return res.status(400).json({ mensaje: 'No pudimos identificar el pedido o el producto seleccionado.' });
    }
    if (!TIPOS.has(tipo) || !MOTIVOS.has(motivo)) {
      return res.status(400).json({ mensaje: 'Elegí un tipo de solicitud y un motivo válidos.' });
    }
    if (descripcion.length < 10) {
      return res.status(400).json({ mensaje: 'Contanos un poco más sobre lo ocurrido (al menos 10 caracteres).' });
    }

    const orden = await Orden.findOne({ _id: ordenId, usuario: req.usuarioId, paymentStatus: 'approved' });
    if (!orden) return res.status(404).json({ mensaje: 'No encontramos una compra pagada asociada a tu cuenta.' });
    const item = orden.productos.id(itemOrdenId);
    if (!item) return res.status(404).json({ mensaje: 'El producto no pertenece a ese pedido.' });
    const cantidadComprada = Math.max(1, Number(item.cantidad) || 1);
    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > cantidadComprada) {
      return res.status(400).json({ mensaje: `La cantidad debe ser un número entero entre 1 y ${cantidadComprada}.` });
    }

    const solicitudAbierta = await SolicitudPostventa.exists({
      orden: orden._id,
      itemOrdenId,
      estado: { $nin: ['rechazada', 'resuelta'] },
    });
    if (solicitudAbierta) {
      return res.status(409).json({ mensaje: 'Ya hay una solicitud abierta para este producto. Podés seguirla desde Mis compras.' });
    }

    const nombreProducto = normalizarTexto(item.nombreProducto || item.camiseta?.nombre || `Producto del pedido #${String(orden._id).slice(-8).toUpperCase()}`, 160);
    const personalizacion = item.personalizacion || {};
    const colores = personalizacion.colores || {};
    const detalleDiseno = [
      personalizacion.modeloBase && `Modelo: ${normalizarTexto(personalizacion.modeloBase, 80)}`,
      [colores.principal && `principal ${normalizarTexto(colores.principal, 40)}`, colores.secundario && `secundario ${normalizarTexto(colores.secundario, 40)}`, colores.cuello && `cuello ${normalizarTexto(colores.cuello, 40)}`].filter(Boolean).length
        ? `Colores: ${[colores.principal && `principal ${normalizarTexto(colores.principal, 40)}`, colores.secundario && `secundario ${normalizarTexto(colores.secundario, 40)}`, colores.cuello && `cuello ${normalizarTexto(colores.cuello, 40)}`].filter(Boolean).join(', ')}`
        : '',
      item.incluyeSponsors ? 'Incluye patrocinadores' : '',
      personalizacion.frente?.tieneNumero && personalizacion.frente?.numero ? `Número en el pecho: ${normalizarTexto(personalizacion.frente.numero, 4)}` : '',
      personalizacion.espalda?.nombre || personalizacion.espalda?.numero
        ? `Espalda: ${[normalizarTexto(personalizacion.espalda.nombre, 80), personalizacion.espalda.numero && `#${normalizarTexto(personalizacion.espalda.numero, 4)}`].filter(Boolean).join(' ')}`
        : '',
    ].filter(Boolean).join(' · ');
    const integrantes = (Array.isArray(item.detallesCustom) ? item.detallesCustom : []).slice(0, 30).map((integrante) => ({
      nombre: normalizarTexto(integrante.nombre, 80),
      numero: normalizarTexto(integrante.numero, 4),
      talle: normalizarTexto(integrante.talle, 20),
      esArquero: Boolean(integrante.esArquero),
    }));
    const solicitud = new SolicitudPostventa({
      orden: orden._id,
      itemOrdenId,
      usuario: req.usuarioId,
      producto: {
        nombre: nombreProducto,
        talle: normalizarTexto(item.talle, 40),
        color: normalizarTexto(item.color, 60),
        sku: normalizarTexto(item.sku, 80),
        personalizada: Boolean(item.esPersonalizada),
        detalleDiseno: normalizarTexto(detalleDiseno, 1000),
        integrantes,
      },
      cantidad,
      tipo,
      motivo,
      descripcion,
      estado: 'recibida',
      eventos: [{ autor: 'sistema', tipo: 'estado', texto: 'Solicitud recibida por ALBIGOL.', estado: 'recibida', visibleCliente: true }],
    });
    await solicitud.save();

    const usuario = await Usuario.findById(req.usuarioId).select('nombre email');
    const correoClienteEnviado = await enviarCorreoSeguro(usuario?.email, crearEmailSolicitudRecibida(usuario || {}, solicitud));
    const correoAdminEnviado = await enviarCorreoSeguro(process.env.EMAIL_USER, crearEmailAvisoAdminPostventa(usuario || {}, solicitud));
    res.status(201).json({
      mensaje: 'Recibimos tu solicitud. Podés seguir las novedades desde Mis compras.',
      solicitud: serializarParaCliente(solicitud),
      correoClienteEnviado,
      correoAdminEnviado,
    });
  } catch (error) {
    console.error('No se pudo crear la solicitud de postventa:', error.message);
    res.status(500).json({ mensaje: 'No se pudo registrar la solicitud. Intentá nuevamente.' });
  }
});

router.post('/mis-solicitudes/:id/mensajes', authMiddleware, limitarMensajeCliente, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ mensaje: 'La solicitud indicada no es válida.' });
    const mensaje = normalizarTexto(req.body?.mensaje);
    if (mensaje.length < 10) return res.status(400).json({ mensaje: 'El mensaje debe tener al menos 10 caracteres.' });
    const solicitud = await SolicitudPostventa.findOne({ _id: req.params.id, usuario: req.usuarioId });
    if (!solicitud) return res.status(404).json({ mensaje: 'No encontramos esa solicitud.' });
    if (['rechazada', 'resuelta'].includes(solicitud.estado)) return res.status(409).json({ mensaje: 'Esta solicitud ya está cerrada.' });

    solicitud.eventos.push({ autor: 'cliente', tipo: 'mensaje', texto: mensaje, visibleCliente: true });
    if (solicitud.estado === 'esperando_cliente') {
      solicitud.estado = 'en_revision';
      solicitud.eventos.push({ autor: 'sistema', tipo: 'estado', texto: 'La información adicional fue enviada al equipo.', estado: 'en_revision', visibleCliente: true });
    }
    await solicitud.save();

    const usuario = await Usuario.findById(req.usuarioId).select('nombre email');
    await enviarCorreoSeguro(process.env.EMAIL_USER, crearEmailAvisoAdminPostventa(usuario || {}, solicitud, mensaje));
    res.json({ mensaje: 'La información se agregó a tu solicitud.', solicitud: serializarParaCliente(solicitud) });
  } catch (error) {
    console.error('No se pudo agregar información a la solicitud:', error.message);
    res.status(500).json({ mensaje: 'No se pudo agregar el mensaje.' });
  }
});

router.get('/admin', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const filtro = {};
    const estado = String(req.query.estado || '');
    if (estado && ESTADOS.has(estado)) filtro.estado = estado;
    const solicitudes = await SolicitudPostventa.find(filtro)
      .populate('usuario', 'nombre email')
      .populate('orden', 'fecha estado total paymentStatus')
      .sort({ createdAt: -1 })
      .limit(300)
      .lean();
    res.json(solicitudes);
  } catch (error) {
    console.error('No se pudieron cargar las solicitudes de postventa:', error.message);
    res.status(500).json({ mensaje: 'No se pudieron cargar las solicitudes.' });
  }
});

router.patch('/admin/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ mensaje: 'La solicitud indicada no es válida.' });
    const solicitud = await SolicitudPostventa.findById(req.params.id).populate('usuario', 'nombre email').populate('orden', 'fecha estado total paymentStatus');
    if (!solicitud) return res.status(404).json({ mensaje: 'No encontramos esa solicitud.' });
    if (['rechazada', 'resuelta'].includes(solicitud.estado)) return res.status(409).json({ mensaje: 'La solicitud está cerrada y no admite más cambios.' });

    const nuevoEstado = req.body?.estado === undefined ? solicitud.estado : String(req.body.estado);
    const nuevaResolucion = req.body?.resolucion === undefined ? solicitud.resolucion : String(req.body.resolucion);
    const mensajeCliente = normalizarTexto(req.body?.mensajeCliente);
    const notaInterna = normalizarTexto(req.body?.notaInterna);
    if (!ESTADOS.has(nuevoEstado) || !RESOLUCIONES.has(nuevaResolucion)) {
      return res.status(400).json({ mensaje: 'El estado o la resolución no son válidos.' });
    }
    if (nuevoEstado !== solicitud.estado && !TRANSICIONES[solicitud.estado]?.has(nuevoEstado)) {
      return res.status(409).json({ mensaje: `No se puede pasar de “${solicitud.estado}” a “${nuevoEstado}”.` });
    }
    if (nuevoEstado === 'rechazada' && mensajeCliente.length < 10) {
      return res.status(400).json({ mensaje: 'Explicale al cliente el motivo antes de cerrar la solicitud como no aprobada.' });
    }
    if (nuevoEstado === 'esperando_cliente' && mensajeCliente.length < 10) {
      return res.status(400).json({ mensaje: 'Indicá qué información necesitás del cliente.' });
    }
    if (['aprobada', 'resuelta'].includes(nuevoEstado) && nuevaResolucion === 'sin_definir') {
      return res.status(400).json({ mensaje: 'Elegí la resolución antes de aprobar o resolver la solicitud.' });
    }

    const cambioEstado = nuevoEstado !== solicitud.estado;
    const cambioResolucion = nuevaResolucion !== solicitud.resolucion;
    const actualizoAlgo = cambioEstado || cambioResolucion || mensajeCliente || notaInterna;
    if (!actualizoAlgo) return res.status(400).json({ mensaje: 'No hay cambios para guardar.' });
    solicitud.estado = nuevoEstado;
    solicitud.resolucion = nuevaResolucion;
    if (cambioEstado) {
      solicitud.eventos.push({ autor: 'admin', tipo: 'estado', texto: mensajeCliente || `El estado cambió a ${nuevoEstado.replace(/_/g, ' ')}.`, estado: nuevoEstado, visibleCliente: true });
    } else if (mensajeCliente) {
      solicitud.eventos.push({ autor: 'admin', tipo: 'mensaje', texto: mensajeCliente, visibleCliente: true });
    }
    if (notaInterna) solicitud.eventos.push({ autor: 'admin', tipo: 'nota', texto: notaInterna, visibleCliente: false });
    await solicitud.save();

    if (cambioEstado) await notificarActualizacionPostventa(solicitud);

    const usuario = solicitud.usuario || await Usuario.findById(solicitud.usuario).select('nombre email');
    let correoClienteEnviado = false;
    if ((cambioEstado || cambioResolucion || mensajeCliente) && usuario?.email) {
      const plantilla = crearEmailActualizacionPostventa(usuario, solicitud, mensajeCliente);
      correoClienteEnviado = await enviarCorreoSeguro(usuario.email, plantilla);
    }
    const actualizado = await SolicitudPostventa.findById(solicitud._id)
      .populate('usuario', 'nombre email')
      .populate('orden', 'fecha estado total paymentStatus')
      .lean();
    res.json({ mensaje: 'La solicitud fue actualizada.', solicitud: actualizado, correoClienteEnviado });
  } catch (error) {
    console.error('No se pudo actualizar la solicitud de postventa:', error.message);
    res.status(500).json({ mensaje: 'No se pudo actualizar la solicitud.' });
  }
});

module.exports = router;
