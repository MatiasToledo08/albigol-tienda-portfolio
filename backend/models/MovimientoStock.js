const mongoose = require('mongoose');

const movimientoStockSchema = new mongoose.Schema({
  producto: { type: mongoose.Schema.Types.ObjectId, ref: 'Camiseta', required: true, index: true },
  nombreProducto: { type: String, required: true, trim: true },
  tipo: { type: String, enum: ['apertura', 'reposicion', 'ajuste', 'venta'], required: true, index: true },
  talle: { type: String, default: '' },
  color: { type: String, default: '' },
  sku: { type: String, default: '' },
  cantidad: { type: Number, required: true, validate: Number.isInteger },
  stockAnterior: { type: Number, required: true, min: 0, validate: Number.isInteger },
  stockNuevo: { type: Number, required: true, min: 0, validate: Number.isInteger },
  motivo: { type: String, trim: true, maxlength: 200, default: '' },
  usuario: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', default: null },
  usuarioEmail: { type: String, trim: true, default: '' },
  referencia: { type: String, trim: true, maxlength: 120, default: '' },
  operacionKey: { type: String, maxlength: 240, unique: true, sparse: true },
  fecha: { type: Date, default: Date.now, index: true },
}, { versionKey: false });

movimientoStockSchema.index({ producto: 1, fecha: -1 });

module.exports = mongoose.model('MovimientoStock', movimientoStockSchema);
