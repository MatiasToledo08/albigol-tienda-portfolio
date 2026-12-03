const mongoose = require('mongoose');

// Esquema para el desglose individual de cada jugador del equipo
const detalleCustomSchema = new mongoose.Schema({
  id: Number,
  nombre: String,
  numero: String,
  talle: String,
  esArquero: Boolean,
  imagenUniforme3D: String,
  imagenFrente: String,  
  imagenEspalda: String,
  configuracion3D: { type: mongoose.Schema.Types.Mixed, default: null }
});

const productoSchema = new mongoose.Schema({
  camiseta: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Camiseta',
    required: false
  },
  cantidad: {
    type: Number,
    default: 1
  },
  talle: {
    type: String,     
    required: false
  },
  color: { type: String, trim: true, maxlength: 40, default: '' },
  nombrePedido: { type: String, trim: true, maxlength: 80, default: '' },
  grupoPedidoId: { type: String, trim: true, maxlength: 64, default: '' },
  sku: { type: String, trim: true, maxlength: 80, default: '' },
  esPersonalizada: { 
    type: Boolean, 
    default: false 
  },
  precioCalculado: { 
    type: Number 
  },
  incluyeSponsors: { type: Boolean, default: false },
  precioUnitarioCalculado: { type: Number },
  descuentoPorVolumen: { type: Number, default: 0 },
  personalizacion: {
    modeloBase: String,
    cuelloTipo: String,
    imagenBase64: String,
    imagenUniforme3D: String,
    imagenFrente: String,  
    imagenEspalda: String, 
    tonoPiel: String,
    configuracion3D: { type: mongoose.Schema.Types.Mixed, default: null },
    patrocinadores: { type: mongoose.Schema.Types.Mixed, default: null },
    pantalon: { type: mongoose.Schema.Types.Mixed, default: null },
    escudoLadoCamiseta: String,
    colores: {
      principal: String,
      secundario: String,
      cuello: String,
      colorNombre: String,
      colorNumero: String
    },
    escudoUrl: String,
    frente: {
      tieneNumero: Boolean,
      numero: String,
      ubicacion: String
    },
    espalda: {
      nombre: String,
      numero: String,
      tipografia: String,
      tipografiaNombre: String,
      tipografiaNumero: String,
      colorTexto: String
    },
    equipacion: { type: mongoose.Schema.Types.Mixed, default: null }
  },
  detallesCustom: [detalleCustomSchema] 
});

const carritoSchema = new mongoose.Schema({
  usuario: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Usuario',
    required: true
  },
  productos: [productoSchema]
});

module.exports = mongoose.model('Carrito', carritoSchema);
