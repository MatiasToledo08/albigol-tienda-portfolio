// backend/models/Resena.js
const mongoose = require('mongoose');

const ResenaSchema = new mongoose.Schema({
  camiseta: { type: mongoose.Schema.Types.ObjectId, ref: 'Camiseta', required: true },
  usuario:  { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true },
  estrellas: { type: Number, min: 1, max: 5, required: true },
  comentario: { type: String, trim: true, default: "" }
}, { timestamps: true });

ResenaSchema.index({ camiseta: 1, usuario: 1 }, { unique: true });

module.exports = mongoose.model('Resena', ResenaSchema);
