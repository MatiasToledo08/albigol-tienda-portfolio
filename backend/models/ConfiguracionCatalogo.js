const mongoose = require('mongoose');

const configuracionCatalogoSchema = new mongoose.Schema({
  clave: { type: String, required: true, unique: true, default: 'catalogo' },
  tiposCamiseta: { type: [String], default: [] },
  categoriasColeccion: { type: [String], default: [] },
  temporadas: { type: [String], default: [] },
  marcas: { type: [String], default: [] },
  equipos: { type: [String], default: [] },
  categoriasProducto: { type: [String], default: [] },
  preciosPersonalizacion: {
    camiseta: { type: Number, min: 0, default: 18000 },
    patrocinadores: { type: Number, min: 0, default: 2000 },
    escudo: { type: Number, min: 0, default: 0 },
    numeroFrente: { type: Number, min: 0, default: 0 },
    nombreEspalda: { type: Number, min: 0, default: 0 },
    numeroEspalda: { type: Number, min: 0, default: 0 },
    pantalones: { type: Number, min: 0, default: 0 },
    medias: { type: Number, min: 0, default: 0 },
  },
}, { timestamps: true });

module.exports = mongoose.model('ConfiguracionCatalogo', configuracionCatalogoSchema);
