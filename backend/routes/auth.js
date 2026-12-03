const express = require('express');
const jwt = require('jsonwebtoken');
const Usuario = require('../models/Usuario');
const authMiddleware = require('../middleware/authMiddleware');
const admin = require('../config/firebaseAdmin');
const transporter = require('../emailService');
const crearLimitador = require('../middleware/rateLimit');
const router = express.Router();
const limitarAcceso = crearLimitador({ ventanaMs: 15 * 60 * 1000, maxSolicitudes: 12 });
const limitarRecuperacion = crearLimitador({ ventanaMs: 15 * 60 * 1000, maxSolicitudes: 5 });

function tokenSecret() {
  if (!process.env.JWT_SECRET) throw new Error('Falta configurar JWT_SECRET');
  return process.env.JWT_SECRET;
}

function crearToken(usuario) {
  return jwt.sign(
    { id: usuario._id, email: usuario.email, nombre: usuario.nombre, rol: usuario.rol },
    tokenSecret(),
    { expiresIn: '7d' }
  );
}

router.post('/register', limitarAcceso, async (req, res) => {
  try {
    const nombre = String(req.body.nombre || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!nombre || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8) {
      return res.status(400).json({ mensaje: 'Ingresá nombre, correo válido y contraseña de al menos 8 caracteres.' });
    }
    if (await Usuario.exists({ email })) return res.status(409).json({ mensaje: 'El email ya está registrado' });
    const usuario = await Usuario.create({ nombre, email, password });
    res.status(201).json({
      token: crearToken(usuario),
      usuario: { id: usuario._id, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol },
    });
  } catch (error) {
    console.error('Error al registrar:', error.message);
    res.status(500).json({ mensaje: 'No se pudo completar el registro.' });
  }
});

router.post('/login', limitarAcceso, async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const usuario = await Usuario.findOne({ email }).select('+password');
    if (!usuario || !password || !(await usuario.compararPassword(password))) {
      return res.status(401).json({ mensaje: 'Credenciales inválidas' });
    }
    res.json({
      token: crearToken(usuario),
      usuario: { id: usuario._id, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol, foto: usuario.foto },
    });
  } catch (error) {
    console.error('Error al iniciar sesión:', error.message);
    res.status(500).json({ mensaje: 'No se pudo iniciar sesión.' });
  }
});

router.post('/forgot-password', limitarRecuperacion, async (req, res) => {
  const respuesta = { mensaje: 'Si el correo está registrado, te enviaremos un enlace para recuperar la cuenta.' };
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!email) return res.status(400).json({ mensaje: 'Ingresá un correo válido.' });
    const usuario = await Usuario.findOne({ email });
    if (!usuario) return res.json(respuesta);
    const token = jwt.sign({ id: usuario._id, purpose: 'password-reset' }, tokenSecret(), { expiresIn: '15m' });
    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
    const enlace = `${frontendUrl}/reset-password/${token}`;
    await transporter.sendMail({
      from: `"ALBIGOL" <${process.env.EMAIL_USER}>`,
      to: usuario.email,
      subject: 'Recuperación de contraseña - ALBIGOL',
      text: `Hola ${usuario.nombre || 'cliente'}, usá este enlace para restablecer tu contraseña dentro de los próximos 15 minutos: ${enlace}`,
    });
    res.json(respuesta);
  } catch (error) {
    console.error('Error al solicitar recuperación:', error.message);
    res.status(500).json({ mensaje: 'No se pudo enviar el enlace de recuperación.' });
  }
});

router.post('/reset-password/:token', limitarRecuperacion, async (req, res) => {
  try {
    const password = String(req.body.password || '');
    if (password.length < 8) return res.status(400).json({ mensaje: 'La contraseña debe tener al menos 8 caracteres.' });
    const decoded = jwt.verify(req.params.token, tokenSecret());
    if (decoded.purpose !== 'password-reset' || !decoded.id) {
      return res.status(400).json({ mensaje: 'Token de recuperación inválido o vencido.' });
    }
    const usuario = await Usuario.findById(decoded.id);
    if (!usuario) return res.status(400).json({ mensaje: 'Token de recuperación inválido o vencido.' });
    usuario.password = password;
    await usuario.save();
    res.json({ mensaje: 'Contraseña actualizada correctamente.' });
  } catch (error) {
    res.status(400).json({ mensaje: 'Token de recuperación inválido o vencido.' });
  }
});

router.put('/perfil', authMiddleware, async (req, res) => {
  try {
    const usuario = await Usuario.findById(req.usuarioId);
    if (!usuario) return res.status(404).json({ mensaje: 'Usuario no encontrado.' });
    if (req.body.nombre !== undefined) usuario.nombre = String(req.body.nombre).trim();
    if (req.body.email !== undefined) {
      const email = String(req.body.email).trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ mensaje: 'El correo no es válido.' });
      if (await Usuario.exists({ email, _id: { $ne: usuario._id } })) return res.status(409).json({ mensaje: 'Ese correo ya está en uso.' });
      usuario.email = email;
    }
    if (req.body.password) {
      if (String(req.body.password).length < 8) return res.status(400).json({ mensaje: 'La contraseña debe tener al menos 8 caracteres.' });
      usuario.password = String(req.body.password);
    }
    await usuario.save();
    res.json({ id: usuario._id, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol, foto: usuario.foto });
  } catch (error) {
    console.error('Error al actualizar perfil:', error.message);
    res.status(500).json({ mensaje: 'No se pudo actualizar el perfil.' });
  }
});

router.post('/google-login', limitarAcceso, async (req, res) => {
  try {
    const tokenFirebase = req.body.tokenFirebase || req.body.token;
    if (!tokenFirebase) return res.status(400).json({ mensaje: 'Falta el token de Google.' });
    const decoded = await admin.auth().verifyIdToken(tokenFirebase);
    const email = String(decoded.email || '').trim().toLowerCase();
    if (!email || !decoded.email_verified) return res.status(401).json({ mensaje: 'Google debe confirmar el correo de la cuenta.' });

    let usuario = await Usuario.findOne({ email });
    if (!usuario) {
      usuario = await Usuario.create({
        nombre: decoded.name || email.split('@')[0],
        email,
        foto: decoded.picture || '',
        googleId: decoded.uid,
      });
    } else if (!usuario.googleId) {
      usuario.googleId = decoded.uid;
      await usuario.save();
    }
    res.json({
      token: crearToken(usuario),
      usuario: { id: usuario._id, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol, foto: usuario.foto },
    });
  } catch (error) {
    console.error('Error al iniciar sesión con Google:', error.message);
    res.status(401).json({ mensaje: 'No se pudo verificar la cuenta de Google.' });
  }
});

module.exports = router;
