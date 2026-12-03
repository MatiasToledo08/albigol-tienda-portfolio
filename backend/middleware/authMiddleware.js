// backend/middleware/authMiddleware.js
const jwt = require('jsonwebtoken');

function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !/^Bearer\s+\S+$/i.test(header)) {
    return res.status(401).json({ mensaje: 'Falta token' });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return res.status(503).json({ mensaje: 'La autenticación no está configurada en el servidor' });
  }

  const token = header.split(/\s+/)[1];

  try {
    const decodificado = jwt.verify(token, secret);
    if (!decodificado.id) {
      return res.status(401).json({ mensaje: 'Token inválido' });
    }
    req.usuarioId = decodificado.id;
    req.usuarioEmail = decodificado.email;
    req.usuarioRol = decodificado.rol;
    next();
  } catch (error) {
    console.error('Error verificando token:', error.message);
    return res.status(401).json({ mensaje: 'Token inválido' });
  }
}

module.exports = authMiddleware;
