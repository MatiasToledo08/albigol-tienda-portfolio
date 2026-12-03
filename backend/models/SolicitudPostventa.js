const mongoose = require('mongoose');

const EventoPostventaSchema = new mongoose.Schema({
  autor: { type: String, enum: ['cliente', 'admin', 'sistema'], required: true },
  tipo: { type: String, enum: ['mensaje', 'estado', 'nota'], required: true },
  texto: { type: String, trim: true, maxlength: 2000, default: '' },
  estado: { type: String, default: '' },
  visibleCliente: { type: Boolean, default: true },
  creadoEn: { type: Date, default: Date.now },
}, { _id: false });

const IntegrantePostventaSchema = new mongoose.Schema({
  nombre: { type: String, trim: true, maxlength: 80, default: '' },
  numero: { type: String, trim: true, maxlength: 4, default: '' },
  talle: { type: String, trim: true, maxlength: 20, default: '' },
  esArquero: { type: Boolean, default: false },
}, { _id: false });

const SolicitudPostventaSchema = new mongoose.Schema({
  orden: { type: mongoose.Schema.Types.ObjectId, ref: 'Orden', required: true, index: true },
  itemOrdenId: { type: mongoose.Schema.Types.ObjectId, required: true },
  usuario: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true, index: true },
  producto: {
    nombre: { type: String, trim: true, maxlength: 160, required: true },
    talle: { type: String, trim: true, maxlength: 40, default: '' },
    color: { type: String, trim: true, maxlength: 60, default: '' },
    sku: { type: String, trim: true, maxlength: 80, default: '' },
    personalizada: { type: Boolean, default: false },
    detalleDiseno: { type: String, trim: true, maxlength: 1000, default: '' },
    integrantes: { type: [IntegrantePostventaSchema], default: [] },
  },
  cantidad: { type: Number, min: 1, required: true },
  tipo: { type: String, enum: ['cambio', 'devolucion', 'problema'], required: true },
  motivo: { type: String, enum: ['cambio_talle', 'producto_danado', 'pedido_incorrecto', 'no_era_lo_esperado', 'otro'], required: true },
  descripcion: { type: String, trim: true, minlength: 10, maxlength: 2000, required: true },
  estado: {
    type: String,
    enum: ['recibida', 'en_revision', 'esperando_cliente', 'aprobada', 'rechazada', 'resuelta'],
    default: 'recibida',
    index: true,
  },
  resolucion: { type: String, enum: ['sin_definir', 'cambio', 'reembolso', 'otra'], default: 'sin_definir' },
  eventos: { type: [EventoPostventaSchema], default: [] },
}, { timestamps: true });

SolicitudPostventaSchema.index({ usuario: 1, createdAt: -1 });
SolicitudPostventaSchema.index({ orden: 1, itemOrdenId: 1, estado: 1 });

module.exports = mongoose.model('SolicitudPostventa', SolicitudPostventaSchema);
