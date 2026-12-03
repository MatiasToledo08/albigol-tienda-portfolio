const mongoose = require("mongoose");

const cuponSchema = new mongoose.Schema({
  codigo: { type: String, required: true, unique: true },
  descuento: { type: Number, required: true, min: 1, max: 99 },
  fechaExpiracion: { type: Date, required: false }, // opcional
  activo: { type: Boolean, default: true },
  tipo: { type: String, enum: ['promocional', 'fidelidad'], default: 'promocional', index: true },
  usuario: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', default: null, index: true },
  rewardKey: { type: String, default: undefined },
  rewardProgramStart: { type: Date, default: null },
  rewardPurchaseCount: { type: Number, default: null },
  ordenOrigen: { type: mongoose.Schema.Types.ObjectId, ref: 'Orden', default: null },
  canjeadaEn: { type: Date, default: null },
  canjeadaOrden: { type: mongoose.Schema.Types.ObjectId, ref: 'Orden', default: null },
}, { timestamps: true });

cuponSchema.index({ rewardKey: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model("Cupon", cuponSchema);
