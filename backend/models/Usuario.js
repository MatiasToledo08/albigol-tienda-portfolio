// backend/models/Usuario.js
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const UsuarioSchema = new mongoose.Schema({
  nombre: { type: String, required: true, trim: true, maxlength: 100 },
  email:  { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: function() { return !this.googleId; }, minlength: 8, select: false },
  googleId: { type: String, default: null },
  rol: { type: String, enum: ['user', 'admin'], default: 'user' },
  foto: { type: String, default: "" },
  direccionEnvio: {
    type: new mongoose.Schema({
      calle: { type: String, trim: true, maxlength: 120, default: '' },
      numero: { type: String, trim: true, maxlength: 20, default: '' },
      pisoDepartamento: { type: String, trim: true, maxlength: 40, default: '' },
      departamento: { type: String, trim: true, maxlength: 100, default: '' },
      localidad: { type: String, trim: true, maxlength: 100, default: '' },
      provincia: { type: String, trim: true, maxlength: 100, default: '' },
      codigoPostal: { type: String, trim: true, uppercase: true, maxlength: 8, default: '' },
      telefono: { type: String, trim: true, maxlength: 30, default: '' },
      referencias: { type: String, trim: true, maxlength: 180, default: '' },
    }, { _id: false }),
    default: () => ({}),
  },
  favoritos: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Camiseta' }],

  resetPasswordToken: { type: String },
  resetPasswordExpires: { type: Date }

}, { timestamps: true });

UsuarioSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

module.exports = mongoose.model('Usuario', UsuarioSchema);
