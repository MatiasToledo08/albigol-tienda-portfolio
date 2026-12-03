const MovimientoStock = require('../models/MovimientoStock');

function claveVariante(talle = '', color = '') {
  return `${String(talle || '').trim().toUpperCase()}\u0000${String(color || '').trim().toLocaleLowerCase('es')}`;
}

function inventarioPorVariante(producto) {
  const filas = Array.isArray(producto?.stockPorTalle) ? producto.stockPorTalle : [];
  if (filas.length) return filas.map((fila) => ({
    talle: String(fila.talle || ''),
    color: String(fila.color || ''),
    sku: String(fila.sku || ''),
    stock: Number(fila.stock || 0),
  }));
  return [{ talle: '', color: '', sku: '', stock: Number(producto?.stock || 0) }];
}

function crearMovimientosDeCambio({ anterior, nuevo, tipo = 'ajuste', motivo = '', usuario = null, usuarioEmail = '', referencia = '' }) {
  const inventarioAnterior = new Map(inventarioPorVariante(anterior).map((fila) => [claveVariante(fila.talle, fila.color), fila]));
  const inventarioNuevo = new Map(inventarioPorVariante(nuevo).map((fila) => [claveVariante(fila.talle, fila.color), fila]));
  const claves = new Set([...inventarioAnterior.keys(), ...inventarioNuevo.keys()]);
  const filas = [];

  for (const clave of claves) {
    const filaAnterior = inventarioAnterior.get(clave);
    const filaNueva = inventarioNuevo.get(clave);
    const stockAnterior = Number(filaAnterior?.stock || 0);
    const stockNuevo = Number(filaNueva?.stock || 0);
    const cantidad = stockNuevo - stockAnterior;
    if (!cantidad) continue;
    filas.push({
      producto: nuevo._id || anterior._id,
      nombreProducto: nuevo.nombre || anterior.nombre || 'Producto',
      tipo,
      talle: filaNueva?.talle || filaAnterior?.talle || '',
      color: filaNueva?.color || filaAnterior?.color || '',
      sku: filaNueva?.sku || filaAnterior?.sku || '',
      cantidad,
      stockAnterior,
      stockNuevo,
      motivo,
      usuario: usuario || undefined,
      usuarioEmail,
      referencia,
    });
  }
  return filas;
}

async function insertarMovimientos(filas) {
  return filas.length ? MovimientoStock.insertMany(filas) : [];
}

async function eliminarMovimientos(movimientos) {
  const ids = (movimientos || []).map((movimiento) => movimiento._id).filter(Boolean);
  if (ids.length) await MovimientoStock.deleteMany({ _id: { $in: ids } });
}

async function asegurarMovimientoVenta(movimiento) {
  return MovimientoStock.updateOne(
    { operacionKey: movimiento.operacionKey },
    { $setOnInsert: movimiento },
    { upsert: true }
  );
}

module.exports = {
  asegurarMovimientoVenta,
  crearMovimientosDeCambio,
  eliminarMovimientos,
  insertarMovimientos,
};
