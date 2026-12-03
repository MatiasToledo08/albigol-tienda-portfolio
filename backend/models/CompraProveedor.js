const mongoose = require('mongoose');

const itemCompraSchema = new mongoose.Schema({
  producto: { type: mongoose.Schema.Types.ObjectId, ref: 'Camiseta', required: true },
  nombreProducto: { type: String, required: true, trim: true, maxlength: 160 },
  categoriaProducto: { type: String, trim: true, maxlength: 60, default: '' },
  talle: { type: String, trim: true, maxlength: 32, default: '' },
  color: { type: String, trim: true, maxlength: 40, default: '' },
  sku: { type: String, trim: true, maxlength: 80, default: '' },
  cantidad: { type: Number, required: true, min: 1, max: 100000, validate: Number.isInteger },
  costoUnitario: { type: Number, required: true, min: 0 },
  cantidadRecibida: { type: Number, min: 0, max: 100000, validate: Number.isInteger, default: 0 },
}, { _id: true });

const compraProveedorSchema = new mongoose.Schema({
  proveedor: { type: mongoose.Schema.Types.ObjectId, ref: 'Proveedor', required: true, index: true },
  numeroOrden: { type: String, trim: true, maxlength: 80, default: '' },
  numeroFactura: { type: String, trim: true, maxlength: 80, default: '' },
  estado: { type: String, enum: ['pendiente', 'procesando', 'parcial', 'recibida', 'cancelada'], default: 'pendiente', index: true },
  estadoPago: { type: String, enum: ['pendiente', 'parcial', 'pagado'], default: 'pendiente' },
  moneda: { type: String, enum: ['ARS', 'USD'], default: 'ARS' },
  fechaPedido: { type: Date, default: Date.now },
  fechaEntregaEstimada: { type: Date, default: null },
  fechaRecepcion: { type: Date, default: null },
  productos: { type: [itemCompraSchema], default: [] },
  subtotal: { type: Number, min: 0, default: 0 },
  costoEnvio: { type: Number, min: 0, default: 0 },
  total: { type: Number, min: 0, default: 0 },
  observaciones: { type: String, trim: true, maxlength: 1200, default: '' },
  creadoPor: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', default: null },
}, { timestamps: true, versionKey: false });

compraProveedorSchema.index({ proveedor: 1, fechaPedido: -1 });

module.exports = mongoose.model('CompraProveedor', compraProveedorSchema);
