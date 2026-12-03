const Usuario = require('../models/Usuario');

async function adminMiddleware(req, res, next) {
  try {
    const usuario = await Usuario.findById(req.usuarioId).select('rol');
    if (!usuario || usuario.rol !== 'admin') {
      return res.status(403).json({ mensaje: 'Acceso solo para administrador' });
    }
    req.usuarioRol = usuario.rol;
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = adminMiddleware;
