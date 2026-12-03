const mongoose = require('mongoose');

const tarifaEnvioSchema = new mongoose.Schema({
  prefijoCodigoPostal: { type: String, required: true, trim: true, uppercase: true, maxlength: 8 },
  costo: { type: Number, required: true, min: 0, max: 10000000 },
  zona: { type: String, trim: true, maxlength: 80, default: '' },
}, { _id: false });

const ConfiguracionEnvioSchema = new mongoose.Schema({
  clave: { type: String, required: true, unique: true, default: 'envios' },
  costoGeneral: { type: Number, min: 0, max: 10000000, default: null },
  tarifas: { type: [tarifaEnvioSchema], default: [] },
}, { timestamps: true });

module.exports = mongoose.model('ConfiguracionEnvio', ConfiguracionEnvioSchema);
