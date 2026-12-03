const mongoose = require('mongoose');

const proveedorSchema = new mongoose.Schema({
  codigo: { type: String, trim: true, uppercase: true, maxlength: 32, default: '' },
  nombre: { type: String, required: true, trim: true, maxlength: 120 },
  razonSocial: { type: String, trim: true, maxlength: 160, default: '' },
  cuit: { type: String, trim: true, maxlength: 11, default: undefined },
  contacto: { type: String, trim: true, maxlength: 120, default: '' },
  cargoContacto: { type: String, trim: true, maxlength: 100, default: '' },
  email: { type: String, trim: true, lowercase: true, maxlength: 160, default: '' },
  telefono: { type: String, trim: true, maxlength: 40, default: '' },
  whatsapp: { type: String, trim: true, maxlength: 40, default: '' },
  sitioWeb: { type: String, trim: true, maxlength: 240, default: '' },
  direccion: { type: String, trim: true, maxlength: 240, default: '' },
  localidad: { type: String, trim: true, maxlength: 120, default: '' },
  provincia: { type: String, trim: true, maxlength: 120, default: '' },
  codigoPostal: { type: String, trim: true, maxlength: 20, default: '' },
  pais: { type: String, trim: true, maxlength: 80, default: 'Argentina' },
  rubros: { type: [String], default: [] },
  marcas: { type: [String], default: [] },
  condicionesPago: { type: String, trim: true, maxlength: 240, default: '' },
  plazoEntregaDias: { type: Number, min: 0, max: 3650, validate: Number.isInteger, default: 0 },
  montoMinimoCompra: { type: Number, min: 0, default: 0 },
  moneda: { type: String, enum: ['ARS', 'USD'], default: 'ARS' },
  notas: { type: String, trim: true, maxlength: 1000, default: '' },
  activo: { type: Boolean, default: true },
}, { timestamps: true });

proveedorSchema.index({ nombre: 1 });
proveedorSchema.index({ cuit: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Proveedor', proveedorSchema);
