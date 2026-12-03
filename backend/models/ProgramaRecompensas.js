const mongoose = require('mongoose');

const ProgramaRecompensasSchema = new mongoose.Schema({
  _id: { type: String, default: 'albigol' },
  activo: { type: Boolean, default: true },
  comprasNecesarias: { type: Number, min: 2, max: 20, default: 3 },
  descuento: { type: Number, min: 1, max: 99, default: 10 },
  vigenciaDias: { type: Number, min: 1, max: 365, default: 30 },
  fechaInicio: { type: Date, default: Date.now },
}, { timestamps: true });

module.exports = mongoose.model('ProgramaRecompensas', ProgramaRecompensasSchema);
