const mongoose = require('mongoose');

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
}, { _id: false });

const OrdenSchema = new mongoose.Schema({
  usuario: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true },
  nombrePedido: { type: String, trim: true, maxlength: 80, default: '' },
  paymentId: { type: String, unique: true, sparse: true },
  externalReference: String,
  productos: [
    {
      camiseta: { type: mongoose.Schema.Types.ObjectId, ref: 'Camiseta' },
      cantidad: Number,
      talle: String,
      color: String,
      sku: String,
      nombreProducto: String,
      nombrePedido: { type: String, trim: true, maxlength: 80, default: '' },
      grupoPedidoId: { type: String, trim: true, maxlength: 64, default: '' },
      categoriaProducto: String,
      marcaProducto: String,
      equipoProducto: String,
      imagenProducto: String,
      precioBaseUnitario: Number,
      precioUnitario: Number,
      incluyeSponsors: { type: Boolean, default: false },
      esPersonalizada: { type: Boolean, default: false },
      precioCalculado: Number,
      personalizacion: {
        modeloBase: String,
        cuelloTipo: String,
        colores: {
          principal: String,
          secundario: String,
          cuello: String,
          colorNombre: String, 
          colorNumero: String  
        },
        imagenBase64: String,
        imagenUniforme3D: String,
        imagenFrente: String,
        imagenEspalda: String,
        tonoPiel: String,
        configuracion3D: { type: mongoose.Schema.Types.Mixed, default: null },
        patrocinadores: { type: mongoose.Schema.Types.Mixed, default: null },
        pantalon: { type: mongoose.Schema.Types.Mixed, default: null },
        escudoLadoCamiseta: String,
        escudoUrl: String,
        frente: { tieneNumero: Boolean, numero: String, ubicacion: String },
        espalda: { nombre: String, numero: String, tipografia: String, tipografiaNombre: String, tipografiaNumero: String, colorTexto: String },
        equipacion: { type: mongoose.Schema.Types.Mixed, default: null }
      },
      detallesCustom: [detalleCustomSchema]
    },
  ],
  fecha: { type: Date, default: Date.now },
  direccionEnvio: { type: mongoose.Schema.Types.Mixed, default: null },
  envio: { type: mongoose.Schema.Types.Mixed, default: null },
  envioCorreoArgentino: { type: mongoose.Schema.Types.Mixed, default: null },
  correoArgentino: {
    apiVersion: { type: String, default: '' },
    customerId: { type: String, default: '' },
    extOrderId: { type: String, default: '' },
    trackingNumber: { type: String, default: '' },
    deliveryType: { type: String, enum: ['D', 'S', ''], default: '' },
    agency: { type: String, default: '' },
    agencyName: { type: String, default: '' },
    importedAt: { type: Date, default: null },
    apiResponse: { type: mongoose.Schema.Types.Mixed, default: null },
    cancelledAt: { type: Date, default: null },
    cancelResponse: { type: mongoose.Schema.Types.Mixed, default: null },
    trackingEvents: { type: [mongoose.Schema.Types.Mixed], default: [] },
    trackingCheckedAt: { type: Date, default: null },
  },
  costoEnvio: { type: Number, min: 0, default: 0 },
  // Snapshot del subtotal anterior al cupón, para conservar el comprobante histórico.
  subtotal: { type: Number, min: 0 },
  descuentoMonto: { type: Number, min: 0, default: 0 },
  total: { type: Number },
  paymentStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'refunded', 'unknown'],
    default: 'unknown',
  },
  incidenciaStock: { type: String, default: null },
  estado: {
    type: String,
    enum: ["Pendiente", "Enviado", "Entregado"],
    default: "Pendiente",
  },
  codigoCupon: { type: String, default: null },
  descuentoAplicado: { type: Number, default: 0 },
});

module.exports = mongoose.model('Orden', OrdenSchema);
