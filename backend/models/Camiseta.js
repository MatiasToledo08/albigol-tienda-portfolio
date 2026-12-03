const mongoose = require('mongoose');

const aplicacionPagoSchema = new mongoose.Schema({
  pagoId: String,
  cantidad: Number,
  talle: { type: String, default: '' },
  color: { type: String, default: '' },
}, { _id: false });

const stockPorTalleSchema = new mongoose.Schema({
  talle: { type: String, required: true },
  color: { type: String, trim: true, maxlength: 40, default: '' },
  sku: { type: String, trim: true, maxlength: 80, default: '' },
  stock: { type: Number, min: 0, validate: Number.isInteger, required: true },
}, { _id: false });

const camisetaSchema = new mongoose.Schema({
  nombre: { type: String, required: true, trim: true, maxlength: 160 },
  categoriaProducto: { type: String, trim: true, maxlength: 60, default: 'camiseta-futbol' },
  tipoCamiseta: { type: String, trim: true, maxlength: 80, default: 'otra' },
  novedad: { type: Boolean, default: false },
  categorias: { type: [String], default: [] },
  temporada: { type: String, trim: true, maxlength: 32, default: '' },
  marca: { type: String, trim: true, maxlength: 100, default: '' },
  equipo: { type: String, trim: true, maxlength: 100, default: '' },
  proveedor: { type: mongoose.Schema.Types.ObjectId, ref: 'Proveedor', default: null },
  codigoProveedor: { type: String, trim: true, maxlength: 80, default: '' },
  costoCompra: { type: Number, min: 0, default: 0 },
  monedaCosto: { type: String, enum: ['ARS', 'USD'], default: 'ARS' },
  precio: { type: Number, required: true, min: 0.01 },
  imagen: { type: String, default: '' },
  imagenes: { type: [String], default: [] },
  descripcion: { type: String, trim: true, maxlength: 1200, default: '' },
  stock: {
    type: Number,
    default: 0,
    min: 0,
    validate: Number.isInteger,
  },
  stockMinimo: { type: Number, min: 0, max: 1000, validate: Number.isInteger, default: 3 },
  stockCritico: { type: Number, min: 0, max: 1000, validate: Number.isInteger, default: 1 },
  stockAgotado: { type: Number, min: 0, max: 1000, validate: Number.isInteger, default: 0 },
  // Idempotencia temporal del ajuste de stock mientras se confirma el pago.
  aplicacionesPago: { type: [aplicacionPagoSchema], default: [], select: false },
  talles: [String],
  colores: { type: [String], default: [] },
  stockPorTalle: { type: [stockPorTalleSchema], default: [] },
  valoraciones: [
    {
      usuario: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Usuario'
      },
      estrellas: Number
    }
  ],
  promedioEstrellas: {
    type: Number,
    default: 0
  },
  cantidadValoraciones: {
    type: Number,
    default: 0
  },
  comentarios: [
    {
      usuario: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Usuario'
      },
      texto: {
        type: String,
        trim: true
      },
      fecha: {
        type: Date,
        default: Date.now
      }
    }
  ]
});

module.exports = mongoose.model('Camiseta', camisetaSchema);
