const Notificacion = require('../models/Notificacion');
const Usuario = require('../models/Usuario');

async function crearNotificacion(datos) {
  const { eventoId, ...notificacion } = datos;
  try {
    await Notificacion.updateOne(
      { eventoId },
      { $setOnInsert: notificacion },
      { upsert: true }
    );
  } catch (error) {
    if (error.code !== 11000) console.error('No se pudo guardar una notificación:', error.message);
  }
}

async function notificarAdministradoresNuevaCompra(orden) {
  try {
    const [administradores, cliente] = await Promise.all([
      Usuario.find({ rol: 'admin' }).select('_id').lean(),
      Usuario.findById(orden.usuario).select('nombre').lean(),
    ]);
    const nombreCliente = String(cliente?.nombre || 'Un cliente').slice(0, 100);
    const total = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(Number(orden.total) || 0);
    await Promise.all(administradores.map((admin) => crearNotificacion({
      usuario: admin._id,
      tipo: 'nueva-compra',
      titulo: 'Nueva compra recibida',
      mensaje: `${nombreCliente} realizó una compra por ${total}.`,
      orden: orden._id,
      eventoId: `nueva-compra:${orden.paymentId}:${admin._id}`,
    })));
  } catch (error) {
    console.error('No se pudo notificar a los administradores por una compra:', error.message);
  }
}

async function notificarCambioEstadoPedido(orden) {
  const usuarioId = orden.usuario?._id || orden.usuario;
  await crearNotificacion({
    usuario: usuarioId,
    tipo: 'estado-pedido',
    titulo: `Pedido ${orden.estado}`,
    mensaje: `El estado de tu pedido #${String(orden._id).slice(-8).toUpperCase()} cambió a ${orden.estado}.`,
    orden: orden._id,
    eventoId: `estado-pedido:${orden._id}:${orden.estado}`,
  });
}

async function notificarActualizacionPostventa(solicitud) {
  const usuarioId = solicitud.usuario?._id || solicitud.usuario;
  if (!usuarioId || !solicitud._id) return;
  const estados = {
    recibida: 'recibida',
    en_revision: 'en revisión',
    esperando_cliente: 'esperando tu respuesta',
    aprobada: 'aprobada',
    rechazada: 'rechazada',
    resuelta: 'resuelta',
  };
  await crearNotificacion({
    usuario: usuarioId,
    tipo: 'estado-postventa',
    titulo: `Actualización de tu solicitud #${String(solicitud._id).slice(-8).toUpperCase()}`,
    mensaje: `El estado de tu solicitud de cambio o devolución ahora es: ${estados[solicitud.estado] || solicitud.estado}. Revisá el detalle en Mis compras.`,
    eventoId: `estado-postventa:${solicitud._id}:${new Date(solicitud.updatedAt || Date.now()).getTime()}`,
  });
}

module.exports = { notificarAdministradoresNuevaCompra, notificarCambioEstadoPedido, notificarActualizacionPostventa };
