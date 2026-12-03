const mongoose = require('mongoose');

const NotificacionSchema = new mongoose.Schema({
  usuario: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true, index: true },
  tipo: { type: String, enum: ['nueva-compra', 'estado-pedido', 'estado-postventa'], required: true },
  titulo: { type: String, required: true, maxlength: 120 },
  mensaje: { type: String, required: true, maxlength: 500 },
  orden: { type: mongoose.Schema.Types.ObjectId, ref: 'Orden', default: null },
  eventoId: { type: String, unique: true, sparse: true },
  leida: { type: Boolean, default: false, index: true },
}, { timestamps: true });

NotificacionSchema.index({ usuario: 1, leida: 1, createdAt: -1 });

module.exports = mongoose.model('Notificacion', NotificacionSchema);
