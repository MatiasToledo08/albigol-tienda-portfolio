const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { MercadoPagoConfig, Payment, Preference } = require('mercadopago');
const authMiddleware = require('../middleware/authMiddleware');
const Carrito = require('../models/Carrito');
const Camiseta = require('../models/Camiseta');
const ConfiguracionCatalogo = require('../models/ConfiguracionCatalogo');
const Orden = require('../models/Orden');
const Checkout = require('../models/Checkout');
const MovimientoStock = require('../models/MovimientoStock');
const Cupon = require('../models/Cupon');
const Usuario = require('../models/Usuario');
const { normalizarCodigoPostal, normalizarDireccionEnvio, cotizarEnvio } = require('../services/envios');
const { notificarAdministradoresNuevaCompra } = require('../services/notificaciones');
const transporter = require('../emailService');
const { crearEmailConfirmacionCompra } = require('../services/emailPlantillas');
const { calcularPrecioPersonalizado, PRECIOS_PERSONALIZACION_DEFAULT } = require('../services/pricing');
const { asegurarRecompensas, anularRecompensasFueraDeProgreso } = require('../services/recompensas');
const crearLimitador = require('../middleware/rateLimit');
const { asegurarMovimientoVenta } = require('../services/movimientosStock');

const limitarPago = crearLimitador({ ventanaMs: 5 * 60 * 1000, maxSolicitudes: 20 });
const limitarConsultaPago = crearLimitador({ ventanaMs: 20 * 60 * 1000, maxSolicitudes: 100 });
const limitarWebhook = crearLimitador({ ventanaMs: 20 * 60 * 1000, maxSolicitudes: 120 });

function validarFirmaWebhook(req, paymentId) {
  const secreto = process.env.MP_WEBHOOK_SECRET;
  const firma = req.headers['x-signature'];
  const requestId = req.headers['x-request-id'];
  const dataId = String(req.query['data.id'] || req.body?.data?.id || paymentId || '').toLowerCase();
  if (!secreto || !firma || !requestId || !dataId) return false;

  const campos = Object.fromEntries(String(firma).split(',').map((segmento) => {
    const [clave, ...resto] = segmento.trim().split('=');
    return [clave, resto.join('=')];
  }));
  if (!/^\d+$/.test(campos.ts || '') || !/^[a-f0-9]{64}$/i.test(campos.v1 || '')) return false;

  const manifiesto = `id:${dataId};request-id:${requestId};ts:${campos.ts};`;
  const esperado = crypto.createHmac('sha256', secreto).update(manifiesto).digest();
  const recibido = Buffer.from(campos.v1, 'hex');
  return recibido.length === esperado.length && crypto.timingSafeEqual(recibido, esperado);
}

function getMercadoPagoClient() {
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) throw new Error('Falta configurar MP_ACCESS_TOKEN en el servidor');
  return new MercadoPagoConfig({ accessToken: token });
}

function getPublicFrontendUrl() {
  try {
    const url = new URL(process.env.FRONTEND_URL || '');
    if (url.protocol !== 'https:' || ['localhost', '127.0.0.1', '::1'].includes(url.hostname)) return null;
    return url.toString().replace(/\/$/, '');
  } catch {
    return null;
  }
}

function getPublicBackendUrl() {
  try {
    const url = new URL(process.env.BACKEND_PUBLIC_URL || '');
    if (url.protocol !== 'https:' || ['localhost', '127.0.0.1', '::1'].includes(url.hostname)) return null;
    return url.toString().replace(/\/$/, '');
  } catch {
    return null;
  }
}

function redondear(valor) {
  return Math.round((Number(valor) + Number.EPSILON) * 100) / 100;
}

function normalizarCampoDestino(valor) {
  return String(valor || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');
}

function crearClaveDestino(direccion = {}) {
  return JSON.stringify({
    calle: normalizarCampoDestino(direccion.calle),
    numero: normalizarCampoDestino(direccion.numero),
    pisoDepartamento: normalizarCampoDestino(direccion.pisoDepartamento),
    departamento: normalizarCampoDestino(direccion.departamento),
    localidad: normalizarCampoDestino(direccion.localidad),
    provincia: normalizarCampoDestino(direccion.provincia),
    codigoPostal: normalizarCodigoPostal(direccion.codigoPostal),
  });
}

function resumirDestino(direccion) {
  return [
    `${direccion.calle} ${direccion.numero}`.trim(),
    direccion.pisoDepartamento && `Piso/depto. ${direccion.pisoDepartamento}`,
    direccion.localidad,
    direccion.departamento && `Dpto. ${direccion.departamento}`,
    direccion.provincia,
    `CP ${direccion.codigoPostal}`,
  ].filter(Boolean).join(' · ');
}

function totalDeLinea(item) {
  return item.esPersonalizada
    ? redondear(item.precioCalculado)
    : redondear(item.precioUnitario * item.cantidad);
}

async function crearSnapshot(carrito, codigoCupon, usuarioId) {
  const snapshots = [];
  const configuracionCatalogo = await ConfiguracionCatalogo.findOne({ clave: 'catalogo' }).select('preciosPersonalizacion').lean();
  const preciosConfigurados = { ...PRECIOS_PERSONALIZACION_DEFAULT, ...(configuracionCatalogo?.preciosPersonalizacion || {}) };

  for (const item of carrito.productos) {
    if (item.esPersonalizada) {
      const prendasPersonalizadas = (item.personalizacion?.equipacion?.prendasPersonalizadas || []).map((prenda) => ({
        ...(prenda.toObject ? prenda.toObject() : prenda),
        precioUnitario: Number(preciosConfigurados[prenda.tipo] ?? prenda.precioUnitario) || 0,
      }));
      const cotizacion = calcularPrecioPersonalizado({
        detallesCustom: item.detallesCustom || [],
        incluyeSponsors: Boolean(item.incluyeSponsors),
        personalizacion: item.personalizacion?.toObject ? item.personalizacion.toObject() : item.personalizacion,
        prendasPersonalizadas,
        precios: preciosConfigurados,
      });
      const descripcionConjunto = prendasPersonalizadas.length
        ? ` + ${prendasPersonalizadas.map((prenda) => prenda.tipo === 'pantalones' ? 'pantalón personalizado' : 'medias personalizadas').join(' + ')}`
        : '';
      snapshots.push({
        cartItemId: item._id,
        camiseta: null,
        nombreProducto: `Camiseta personalizada${descripcionConjunto} (${item.personalizacion?.modeloBase || 'Equipo'})`,
        nombrePedido: item.nombrePedido || '',
        grupoPedidoId: item.grupoPedidoId || '',
        categoriaProducto: 'camiseta-futbol',
        equipoProducto: '',
        imagenProducto: item.detallesCustom?.[0]?.imagenUniforme3D || item.personalizacion?.imagenUniforme3D || item.personalizacion?.imagenBase64 || item.personalizacion?.imagenFrente || '',
        cantidad: cotizacion.cantidad,
        talle: item.talle || 'Personalizado',
        precioBaseUnitario: cotizacion.precioUnitarioConjunto,
        precioUnitario: cotizacion.precioUnitarioConjunto,
        precioCalculado: cotizacion.total,
        esPersonalizada: true,
        incluyeSponsors: Boolean(item.incluyeSponsors),
        personalizacion: item.personalizacion?.toObject ? item.personalizacion.toObject() : item.personalizacion,
        detallesCustom: (item.detallesCustom || []).map((jugador) => jugador.toObject ? jugador.toObject() : jugador),
      });
      continue;
    }

    const camiseta = item.camiseta;
    if (!camiseta) throw Object.assign(new Error('Hay un producto del carrito que ya no existe.'), { statusCode: 409 });
    const tallesDisponibles = camiseta.talles || [];
    if (tallesDisponibles.length
      ? !tallesDisponibles.includes(item.talle)
      : Boolean(item.talle)) {
      throw Object.assign(new Error(`La variante ${item.talle || ''} ya no está disponible para ${camiseta.nombre}.`), { statusCode: 409 });
    }
    const coloresDisponibles = camiseta.colores || [];
    if (coloresDisponibles.length && !coloresDisponibles.some((color) => color.toLocaleLowerCase('es') === String(item.color || '').toLocaleLowerCase('es'))) {
      throw Object.assign(new Error(`El color ${item.color || ''} ya no está disponible para ${camiseta.nombre}.`), { statusCode: 409 });
    }
    const cantidadMaxima = item.grupoPedidoId ? 30 : 20;
    if (!Number.isInteger(item.cantidad) || item.cantidad < 1 || item.cantidad > cantidadMaxima) {
      throw Object.assign(new Error('La cantidad de un producto no es válida.'), { statusCode: 400 });
    }
    const stockPorTalle = Array.isArray(camiseta.stockPorTalle) ? camiseta.stockPorTalle : [];
    const varianteSeleccionada = stockPorTalle.find((fila) => fila.talle === (item.talle || '')
      && String(fila.color || '').toLocaleLowerCase('es') === String(item.color || '').toLocaleLowerCase('es'));
    const stockDisponible = stockPorTalle.length
      ? Number(varianteSeleccionada?.stock || 0)
      : Number(camiseta.stock || 0);
    if (stockDisponible < item.cantidad) {
      throw Object.assign(new Error(`No hay stock suficiente de ${camiseta.nombre}.`), { statusCode: 409 });
    }

    snapshots.push({
      cartItemId: item._id,
      camiseta: camiseta._id,
      nombreProducto: camiseta.nombre || 'Camiseta',
      nombrePedido: item.nombrePedido || '',
      grupoPedidoId: item.grupoPedidoId || '',
      categoriaProducto: camiseta.categoriaProducto || 'camiseta-futbol',
      marcaProducto: camiseta.marca || '',
      equipoProducto: camiseta.equipo || '',
      imagenProducto: camiseta.imagen || '',
      cantidad: item.cantidad,
      talle: item.talle || '',
      color: item.color || '',
      sku: varianteSeleccionada?.sku || item.sku || '',
      precioBaseUnitario: redondear(camiseta.precio),
      precioUnitario: redondear(camiseta.precio),
      precioCalculado: null,
      esPersonalizada: false,
      incluyeSponsors: false,
      personalizacion: null,
      detallesCustom: [],
    });
  }

  const subtotal = redondear(snapshots.reduce((sum, item) => sum + totalDeLinea(item), 0));
  let descuentoAplicado = 0;
  let cupon = null;
  if (codigoCupon) {
    const codigo = String(codigoCupon).trim().toUpperCase();
    cupon = await Cupon.findOne({ codigo, activo: true });
    if (!cupon || (cupon.fechaExpiracion && cupon.fechaExpiracion < new Date())) {
      throw Object.assign(new Error('El cupón no es válido o ya venció.'), { statusCode: 400 });
    }
    if (cupon.usuario && String(cupon.usuario) !== String(usuarioId)) {
      throw Object.assign(new Error('Este cupón pertenece a otra cuenta.'), { statusCode: 403 });
    }
    if (cupon.tipo === 'fidelidad' && cupon.canjeadaEn) {
      throw Object.assign(new Error('Este cupón de recompensa ya fue utilizado.'), { statusCode: 400 });
    }
    descuentoAplicado = Number(cupon.descuento);
  }

  const factorDescuento = (100 - descuentoAplicado) / 100;
  for (const item of snapshots) {
    item.precioBaseUnitario = redondear(item.precioUnitario);
    item.precioUnitario = redondear(item.precioUnitario * factorDescuento);
    if (item.esPersonalizada) item.precioCalculado = redondear(item.precioUnitario * item.cantidad);
  }
  const total = redondear(snapshots.reduce((sum, item) => sum + totalDeLinea(item), 0));
  if (!Number.isFinite(total) || total <= 0) {
    throw Object.assign(new Error('El total de la compra no es válido.'), { statusCode: 400 });
  }
  return { snapshots, subtotal, total, codigoCupon: cupon?.codigo || null, descuentoAplicado };
}

async function registrarCanjeRecompensa(checkout, orden) {
  try {
    if (!checkout.codigoCupon) return;
    const cupon = await Cupon.findOne({
      codigo: checkout.codigoCupon,
      tipo: 'fidelidad',
      usuario: checkout.usuario,
    });
    if (!cupon) return;
    await Cupon.updateOne({ _id: cupon._id, canjeadaEn: null }, {
      $set: { canjeadaEn: new Date(), canjeadaOrden: orden._id },
    });
  } catch (error) {
    console.error('No se pudo registrar el uso del cupón de fidelidad:', error.message);
  }
}

async function vaciarProductosComprados(checkout) {
  const carrito = await Carrito.findOne({ usuario: checkout.usuario });
  if (!carrito) return;

  for (const compra of checkout.productos) {
    const item = carrito.productos.id(compra.cartItemId);
    if (!item) continue;
    if (!compra.esPersonalizada && item.cantidad > compra.cantidad) {
      // Si se aumentó la cantidad en otra pestaña mientras se pagaba, conservar lo agregado.
      item.cantidad -= compra.cantidad;
    } else {
      item.deleteOne();
    }
  }
  await carrito.save();
}

async function limpiarMarcasDeStock(paymentId, productoIds) {
  await Promise.all(productoIds.map((id) => Camiseta.updateOne(
    { _id: id },
    { $pull: { aplicacionesPago: { pagoId: paymentId } } }
  )));
}

async function restaurarStockAplicado(camisetaId, pagoId, cantidad, talle, color, usaStockPorTalle) {
  const colorCoincidente = { $in: [color || '', null] };
  const marcador = { pagoId, talle, color: colorCoincidente };
  const cambios = {
    $inc: { stock: cantidad },
    $pull: { aplicacionesPago: marcador },
  };
  const opciones = {};
  if (usaStockPorTalle) {
    cambios.$inc['stockPorTalle.$[variante].stock'] = cantidad;
    opciones.arrayFilters = [{ 'variante.talle': talle, 'variante.color': colorCoincidente }];
  }
  return Camiseta.updateOne(
    { _id: camisetaId, aplicacionesPago: { $elemMatch: marcador } },
    cambios,
    opciones
  );
}

async function procesarPagoAprobado(paymentId, usuarioIdSolicitante) {
  const client = getMercadoPagoClient();
  const payment = await new Payment(client).get({ id: paymentId });
  if (payment.status !== 'approved') {
    return { aprobado: false, estado: payment.status || 'desconocido' };
  }

  const externalReference = String(payment.external_reference || '');
  const checkout = await Checkout.findOne({ externalReference });
  if (!checkout) {
    const error = new Error('No encontramos el checkout asociado a este pago. Contactá a soporte con el número de pago.');
    error.statusCode = 409;
    throw error;
  }
  if (usuarioIdSolicitante && String(checkout.usuario) !== String(usuarioIdSolicitante)) {
    const error = new Error('El pago no corresponde al usuario autenticado');
    error.statusCode = 403;
    throw error;
  }
  if (Math.abs(Number(payment.transaction_amount) - Number(checkout.total)) > 0.01
    || (payment.currency_id && payment.currency_id !== 'ARS')) {
    const error = new Error('El importe aprobado no coincide con el checkout guardado.');
    error.statusCode = 409;
    throw error;
  }

  const pagoId = String(payment.id);
  let orden = await Orden.findOne({ paymentId: pagoId });
  if (orden) {
    await notificarAdministradoresNuevaCompra(orden);
    await registrarCanjeRecompensa(checkout, orden);
    const recompensa = await asegurarRecompensas(orden.usuario);
    await Checkout.updateOne({ _id: checkout._id }, {
      $set: { estado: orden.incidenciaStock ? 'stock_issue' : 'approved', orden: orden._id, paymentId: pagoId, processingStartedAt: null },
    });
    await vaciarProductosComprados(checkout);
    await limpiarMarcasDeStock(pagoId, checkout.productos.map((item) => item.camiseta).filter(Boolean));
    return { aprobado: true, orden, incidenciaStock: orden.incidenciaStock || null, repetido: true, recompensa };
  }

  const haceCincoMinutos = new Date(Date.now() - 5 * 60 * 1000);
  const checkoutTomado = await Checkout.findOneAndUpdate({
    _id: checkout._id,
    $or: [
      { estado: 'pending' },
      { estado: { $in: ['rejected', 'cancelled'] } },
      { estado: 'processing', processingStartedAt: { $lt: haceCincoMinutos } },
    ],
  }, {
    $set: { estado: 'processing', paymentId: pagoId, processingStartedAt: new Date() },
  }, { new: true });

  if (!checkoutTomado) {
    orden = await Orden.findOne({ paymentId: pagoId });
    if (orden) {
      await notificarAdministradoresNuevaCompra(orden);
      await registrarCanjeRecompensa(checkout, orden);
      const recompensa = await asegurarRecompensas(orden.usuario);
      return { aprobado: true, orden, incidenciaStock: orden.incidenciaStock || null, repetido: true, recompensa };
    }
    return { aprobado: false, estado: 'processing' };
  }

  const cantidadesPorVariante = new Map();
  for (const item of checkoutTomado.productos) {
    if (item.camiseta) {
      const id = String(item.camiseta);
      const talle = String(item.talle || '');
      const color = String(item.color || '');
      const clave = `${id}\u0000${talle}\u0000${color.toLocaleLowerCase('es')}`;
      const actual = cantidadesPorVariante.get(clave) || { camisetaId: id, talle, color, cantidad: 0 };
      actual.cantidad += item.cantidad;
      cantidadesPorVariante.set(clave, actual);
    }
  }

  const stockAplicado = [];
  let incidenciaStock = null;
  try {
    for (const { camisetaId, talle, color, cantidad } of cantidadesPorVariante.values()) {
      const colorCoincidente = { $in: [color || '', null] };
      const marcador = { pagoId, talle, color: colorCoincidente };
      const productoActual = await Camiseta.findById(camisetaId).select('nombre stock stockPorTalle');
      const usaStockPorTalle = Boolean(productoActual?.stockPorTalle?.length);
      const yaAplicado = await Camiseta.exists({ _id: camisetaId, aplicacionesPago: { $elemMatch: marcador } });
      const marcadorAntiguo = !usaStockPorTalle && await Camiseta.exists({
        _id: camisetaId,
        aplicacionesPago: { $elemMatch: { pagoId, talle: { $exists: false } } },
      });
      if (yaAplicado || marcadorAntiguo) continue;
      const filtro = {
        _id: camisetaId,
        stock: { $gte: cantidad },
        $and: [
          { aplicacionesPago: { $not: { $elemMatch: marcador } } },
          ...(!usaStockPorTalle ? [{ aplicacionesPago: { $not: { $elemMatch: { pagoId, talle: { $exists: false } } } } }] : []),
        ],
      };
      const cambios = {
        $inc: { stock: -cantidad },
        $push: { aplicacionesPago: { pagoId, cantidad, talle, color } },
      };
      if (usaStockPorTalle) {
        filtro.stockPorTalle = { $elemMatch: { talle, color: colorCoincidente, stock: { $gte: cantidad } } };
        cambios.$inc['stockPorTalle.$.stock'] = -cantidad;
      }
      const actualizada = await Camiseta.findOneAndUpdate(filtro, cambios, { new: true });
      if (!actualizada) {
        const camiseta = await Camiseta.findById(camisetaId).select('nombre stock');
        const yaQuedoRegistrado = await Camiseta.exists({ _id: camisetaId, aplicacionesPago: { $elemMatch: marcador } })
          || (!usaStockPorTalle && await Camiseta.exists({ _id: camisetaId, aplicacionesPago: { $elemMatch: { pagoId, talle: { $exists: false } } } }));
        if (yaQuedoRegistrado) continue;
        incidenciaStock = camiseta
          ? `Pago aprobado, pero no quedó stock suficiente de ${camiseta.nombre}${talle ? ` (${talle})` : ''}.`
          : 'Pago aprobado, pero un producto fue eliminado antes de registrar la orden.';
        break;
      }
      const varianteActualizada = actualizada.stockPorTalle?.find((fila) => fila.talle === talle
        && String(fila.color || '').toLocaleLowerCase('es') === color.toLocaleLowerCase('es'));
      stockAplicado.push({
        camisetaId,
        cantidad,
        talle,
        color,
        usaStockPorTalle,
        nombreProducto: actualizada.nombre || productoActual?.nombre || 'Producto',
        sku: varianteActualizada?.sku || '',
        stockNuevo: usaStockPorTalle ? Number(varianteActualizada?.stock || 0) : Number(actualizada.stock || 0),
        stockAnterior: (usaStockPorTalle ? Number(varianteActualizada?.stock || 0) : Number(actualizada.stock || 0)) + cantidad,
      });
    }

    if (incidenciaStock) {
      await Promise.all(stockAplicado.map(({ camisetaId, cantidad, talle, color, usaStockPorTalle }) => restaurarStockAplicado(camisetaId, pagoId, cantidad, talle, color, usaStockPorTalle)));
    } else {
      await Promise.all(stockAplicado.map(({ camisetaId, cantidad, talle, color, nombreProducto, sku, stockAnterior, stockNuevo }) => {
        const colorNormalizado = String(color || '').toLocaleLowerCase('es');
        const operacionKey = `${pagoId}|${camisetaId}|${talle}|${colorNormalizado}`;
        return asegurarMovimientoVenta({
          producto: camisetaId,
          nombreProducto,
          tipo: 'venta',
          talle,
          color,
          sku,
          cantidad: -cantidad,
          stockAnterior,
          stockNuevo,
          motivo: 'Venta online',
          usuario: checkoutTomado.usuario,
          referencia: pagoId,
          operacionKey,
        });
      }));
    }

    const productosOrden = checkoutTomado.productos.map((item) => ({
      camiseta: item.camiseta || undefined,
      nombreProducto: item.nombreProducto,
      nombrePedido: item.nombrePedido || '',
      grupoPedidoId: item.grupoPedidoId || '',
      categoriaProducto: item.categoriaProducto,
      marcaProducto: item.marcaProducto,
      equipoProducto: item.equipoProducto,
      imagenProducto: item.imagenProducto,
      precioUnitario: item.precioUnitario,
      cantidad: item.cantidad,
      talle: item.talle,
      color: item.color,
      sku: item.sku,
      precioBaseUnitario: item.precioBaseUnitario,
      esPersonalizada: item.esPersonalizada,
      precioCalculado: item.precioCalculado,
      personalizacion: item.personalizacion,
      detallesCustom: item.detallesCustom,
    }));

    orden = new Orden({
      usuario: checkoutTomado.usuario,
      nombrePedido: checkoutTomado.productos.find((producto) => producto.nombrePedido)?.nombrePedido || '',
      paymentId: pagoId,
      externalReference,
      productos: productosOrden,
      direccionEnvio: checkoutTomado.direccionEnvio,
      envio: checkoutTomado.envio || checkoutTomado.envioCorreoArgentino,
      costoEnvio: checkoutTomado.costoEnvio,
      subtotal: checkoutTomado.subtotal,
      descuentoMonto: Math.max(0, Number(checkoutTomado.subtotal || 0) - (Number(checkoutTomado.total || 0) - Number(checkoutTomado.costoEnvio || 0))),
      total: checkoutTomado.total,
      codigoCupon: checkoutTomado.codigoCupon,
      descuentoAplicado: checkoutTomado.descuentoAplicado,
      paymentStatus: 'approved',
      estado: 'Pendiente',
      incidenciaStock,
    });
    try {
      await orden.save();
    } catch (error) {
      if (error.code !== 11000) throw error;
      orden = await Orden.findOne({ paymentId: pagoId });
      if (!orden) throw error;
    }

    await registrarCanjeRecompensa(checkoutTomado, orden);
    const recompensa = await asegurarRecompensas(orden.usuario);

    await Checkout.updateOne({ _id: checkoutTomado._id }, {
      $set: {
        estado: incidenciaStock ? 'stock_issue' : 'approved',
        orden: orden._id,
        paymentId: pagoId,
        processingStartedAt: null,
        incidenciaStock,
      },
    });
    await vaciarProductosComprados(checkoutTomado);
    await limpiarMarcasDeStock(pagoId, [...new Set([...cantidadesPorVariante.values()].map((item) => item.camisetaId))]);
    await enviarComprobante(checkoutTomado, orden);
    await notificarAdministradoresNuevaCompra(orden);
    return { aprobado: true, orden, incidenciaStock, repetido: false, recompensa };
  } catch (error) {
    // Si aún no existe una orden, devolver el stock aplicado permite reintentar sin perder unidades.
    const ordenPersistida = await Orden.findOne({ paymentId: pagoId }).catch(() => null);
    if (!ordenPersistida) {
      await Promise.all(stockAplicado.map(({ camisetaId, cantidad, talle, color, usaStockPorTalle }) => restaurarStockAplicado(camisetaId, pagoId, cantidad, talle, color, usaStockPorTalle)));
      await MovimientoStock.deleteMany({ referencia: pagoId, tipo: 'venta' });
      await Checkout.updateOne({ _id: checkoutTomado._id }, {
        $set: { estado: 'pending', processingStartedAt: null, incidenciaStock: null },
      });
    }
    throw error;
  }
}

async function enviarComprobante(checkout, orden) {
  try {
    const usuario = await Usuario.findById(checkout.usuario).select('nombre email');
    if (!usuario?.email || !process.env.EMAIL_USER || !process.env.EMAIL_PASS) return;
    const correo = crearEmailConfirmacionCompra(usuario, orden);
    const avisoStock = orden.incidenciaStock
      ? '<p style="padding:12px 14px;border-radius:10px;background:#fff7e8;color:#80540b;font-size:13px"><strong>Revisión de disponibilidad:</strong> nuestro equipo está revisando un detalle del pedido y se comunicará con vos.</p>'
      : '';
    await transporter.sendMail({
      from: `"ALBIGOL" <${process.env.EMAIL_USER}>`,
      to: usuario.email,
      subject: correo.subject,
      html: avisoStock ? correo.html.replace('</main>', `${avisoStock}</main>`) : correo.html,
      text: `${correo.text}${orden.incidenciaStock ? '\n\nRevisión de disponibilidad: nuestro equipo está revisando un detalle del pedido y se comunicará con vos.' : ''}`,
    });
  } catch (error) {
    console.error('No se pudo enviar el comprobante de compra:', error.message);
  }
}

router.post('/crear-preferencia', limitarPago, authMiddleware, async (req, res) => {
  let checkout;
  try {
    const client = getMercadoPagoClient();
    const carrito = await Carrito.findOne({ usuario: req.usuarioId }).populate('productos.camiseta');
    if (!carrito || carrito.productos.length === 0) return res.status(400).json({ error: 'El carrito está vacío' });

    const envioSolicitado = req.body.envio || req.body.envioCorreoArgentino || {};
    const resultadoDireccion = normalizarDireccionEnvio(req.body.direccionEnvio);
    if (resultadoDireccion.error) return res.status(400).json({ error: resultadoDireccion.error });
    const postalCodeDestination = normalizarCodigoPostal(resultadoDireccion.direccion.codigoPostal);
    const codigoPostalCotizado = normalizarCodigoPostal(envioSolicitado.postalCodeDestination || envioSolicitado.addressPostalCode);
    if (!codigoPostalCotizado || codigoPostalCotizado !== postalCodeDestination) {
      return res.status(400).json({ error: 'La cotización no coincide con el código postal de la dirección. Calculá el envío nuevamente.' });
    }
    if (!envioSolicitado.destination || crearClaveDestino(envioSolicitado.destination) !== crearClaveDestino(resultadoDireccion.direccion)) {
      return res.status(400).json({ error: 'La dirección cambió después de calcular el envío. Volvé a cotizar para confirmar el destino.' });
    }
    const tarifaLocal = await cotizarEnvio(postalCodeDestination);
    if (!tarifaLocal) return res.status(409).json({ error: 'No tenemos una tarifa configurada para el código postal de destino. Contactanos para coordinar el envío.' });
    const costoCotizado = Number(Number(tarifaLocal.costo).toFixed(2));
    if (!Number.isFinite(Number(envioSolicitado.price)) || Math.abs(Number(envioSolicitado.price) - costoCotizado) > 0.01) {
      return res.status(409).json({ error: 'La tarifa de envío cambió. Revisá el importe actualizado antes de pagar.', tarifaActualizada: { price: costoCotizado, zone: tarifaLocal.zona || '' } });
    }

    const tarifaEnvio = {
      costo: costoCotizado,
      zona: tarifaLocal.zona || '',
      envio: {
        postalCodeDestination,
        productType: 'ENVIO_DOMICILIO',
        productName: 'Envío a domicilio',
        price: costoCotizado,
        prefijoCodigoPostal: tarifaLocal.prefijoCodigoPostal,
        zone: tarifaLocal.zona || '',
      destination: resultadoDireccion.direccion,
      destinationSummary: resumirDestino(resultadoDireccion.direccion),
        quotedAt: new Date(),
      },
    };

    const externalReference = `${req.usuarioId}:${crypto.randomBytes(16).toString('hex')}`;
    const resumen = await crearSnapshot(carrito, req.body.codigoCupon, req.usuarioId);
    const usuario = await Usuario.findById(req.usuarioId).select('nombre email');
    if (!usuario) return res.status(401).json({ error: 'Iniciá sesión nuevamente para pagar.' });

    const itemsMP = resumen.snapshots.map((item) => ({
      title: item.nombreProducto,
      unit_price: item.esPersonalizada ? item.precioCalculado : item.precioUnitario,
      quantity: item.esPersonalizada ? 1 : item.cantidad,
      currency_id: 'ARS',
    }));
    if (tarifaEnvio.costo > 0) {
      itemsMP.push({ title: `Envío a domicilio · ${resultadoDireccion.direccion.localidad}, ${resultadoDireccion.direccion.provincia} (CP ${postalCodeDestination})`, unit_price: tarifaEnvio.costo, quantity: 1, currency_id: 'ARS' });
    }
    const totalPedido = redondear(resumen.total + tarifaEnvio.costo);
    const totalMP = redondear(itemsMP.reduce((sum, item) => sum + item.unit_price * item.quantity, 0));
    if (Math.abs(totalMP - totalPedido) > 0.01) throw new Error('No se pudo calcular un total consistente para el pago.');

    checkout = await Checkout.create({
      usuario: req.usuarioId,
      externalReference,
      productos: resumen.snapshots,
      subtotal: resumen.subtotal,
      direccionEnvio: resultadoDireccion.direccion,
      envio: tarifaEnvio.envio,
      costoEnvio: tarifaEnvio.costo,
      total: totalPedido,
      codigoCupon: resumen.codigoCupon,
      descuentoAplicado: resumen.descuentoAplicado,
      estado: 'pending',
    });

    const esTokenDePrueba = String(process.env.MP_ACCESS_TOKEN).startsWith('TEST-');
    const frontendUrl = getPublicFrontendUrl();
    const preferenceBody = {
      items: itemsMP,
      payer: esTokenDePrueba
        ? { name: 'Juan', surname: 'Perez', email: 'test_user_123456@testuser.com', phone: { area_code: '11', number: '44444444' }, identification: { type: 'DNI', number: '11111111' } }
        : { name: usuario.nombre || 'Cliente', email: usuario.email },
      external_reference: externalReference,
    };

    if (frontendUrl) {
      preferenceBody.back_urls = {
        success: `${frontendUrl}/pago-exitoso`,
        failure: `${frontendUrl}/carrito`,
        pending: `${frontendUrl}/carrito`,
      };
      preferenceBody.auto_return = 'approved';
    }
    const backendUrl = getPublicBackendUrl();
    if (backendUrl && process.env.MP_WEBHOOK_SECRET) {
      preferenceBody.notification_url = `${backendUrl}/api/pagos/webhook`;
    }

    const result = await new Preference(client).create({ body: preferenceBody });
    await Checkout.updateOne({ _id: checkout._id }, { $set: { preferenceId: String(result.id) } });
      res.json({ id: result.id, externalReference, total: totalPedido, costoEnvio: tarifaEnvio.costo, init_point: result.init_point, sandbox_init_point: result.sandbox_init_point });
  } catch (error) {
    if (checkout?._id) await Checkout.deleteOne({ _id: checkout._id }).catch(() => {});
    console.error('Error al crear preferencia en Mercado Pago:', error);
    res.status(error.statusCode || 500).json({ error: error.message || 'Error interno al generar el pago' });
  }
});

router.post('/estado-checkout', limitarConsultaPago, authMiddleware, async (req, res) => {
  try {
    const externalReference = String(req.body.externalReference || '');
    const checkout = await Checkout.findOne({ externalReference, usuario: req.usuarioId });
    if (!checkout) return res.status(404).json({ error: 'No encontramos este checkout para tu cuenta.' });
    if (checkout.estado === 'approved' || checkout.estado === 'stock_issue') {
      const recompensa = checkout.orden
        ? await Cupon.findOne({ tipo: 'fidelidad', usuario: req.usuarioId, ordenOrigen: checkout.orden, activo: true }).select('codigo descuento')
        : null;
      return res.json({ aprobado: true, ordenId: checkout.orden, incidenciaStock: checkout.incidenciaStock, recompensa });
    }
    if (checkout.estado === 'refunded') return res.json({ aprobado: false, estado: 'refunded' });

    const client = getMercadoPagoClient();
    const busqueda = await new Payment(client).search({
      options: { external_reference: externalReference, sort: 'date_created', criteria: 'desc', limit: 10 },
    });
    const pagos = (busqueda.results || []).filter((payment) => payment.external_reference === externalReference);
    const pagoAprobado = pagos.find((payment) => payment.status === 'approved');
    if (pagoAprobado) {
      const resultado = await procesarPagoAprobado(pagoAprobado.id, req.usuarioId);
      return res.json({ aprobado: resultado.aprobado, ordenId: resultado.orden?._id, incidenciaStock: resultado.incidenciaStock, recompensa: resultado.recompensa ? { codigo: resultado.recompensa.codigo, descuento: resultado.recompensa.descuento } : null });
    }
    const pagoReciente = pagos[0];
    if (pagoReciente && ['rejected', 'cancelled', 'refunded'].includes(pagoReciente.status)) {
      await Checkout.updateOne({ _id: checkout._id, estado: 'pending' }, { $set: { estado: pagoReciente.status } });
    }
    res.json({ aprobado: false, estado: pagoReciente?.status || checkout.estado });
  } catch (error) {
    console.error('Error al consultar el estado del pago:', error);
    res.status(error.statusCode || 500).json({ error: error.message || 'No se pudo consultar el pago' });
  }
});

router.post('/confirmar', limitarPago, authMiddleware, async (req, res) => {
  try {
    const paymentId = req.body.paymentId || req.body.collectionId;
    if (!paymentId) return res.status(400).json({ error: 'Falta el identificador del pago' });
    const resultado = await procesarPagoAprobado(paymentId, req.usuarioId);
    if (!resultado.aprobado) {
      return res.status(409).json({ aprobado: false, estado: resultado.estado, error: 'Mercado Pago todavía no confirmó el pago' });
    }
    res.json({ aprobado: true, ordenId: resultado.orden?._id, incidenciaStock: resultado.incidenciaStock, recompensa: resultado.recompensa ? { codigo: resultado.recompensa.codigo, descuento: resultado.recompensa.descuento } : null });
  } catch (error) {
    console.error('Error al confirmar el pago:', error);
    res.status(error.statusCode || 500).json({ error: error.message || 'No se pudo confirmar el pago' });
  }
});

router.post('/webhook', limitarWebhook, async (req, res) => {
  const paymentId = req.query['data.id'] || req.body?.data?.id;
  if (!paymentId) return res.sendStatus(400);
  if (!validarFirmaWebhook(req, paymentId)) return res.sendStatus(401);
  try {
    const client = getMercadoPagoClient();
    const payment = await new Payment(client).get({ id: paymentId });
    if (!payment.external_reference) return res.sendStatus(200);
    const checkout = await Checkout.findOne({ externalReference: payment.external_reference });
    if (!checkout) return res.sendStatus(200);
    if (payment.status === 'approved') {
      await procesarPagoAprobado(paymentId, String(checkout.usuario));
    } else if (['rejected', 'cancelled', 'refunded'].includes(payment.status)) {
      if (payment.status === 'refunded') {
        await Checkout.updateOne({ _id: checkout._id }, { $set: { estado: 'refunded' } });
        await Orden.updateOne({ paymentId: String(paymentId) }, { $set: { paymentStatus: 'refunded' } });
        await anularRecompensasFueraDeProgreso(checkout.usuario);
      } else {
        await Checkout.updateOne({ _id: checkout._id, estado: 'pending' }, { $set: { estado: payment.status } });
      }
    }
    res.sendStatus(200);
  } catch (error) {
    console.error('Error al procesar webhook de Mercado Pago:', error);
    res.sendStatus(500);
  }
});

module.exports = router;
