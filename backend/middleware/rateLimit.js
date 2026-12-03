const MAX_CLIENTES = 10000;

function crearLimitador({ ventanaMs, maxSolicitudes, mensaje }) {
  const clientes = new Map();
  return (req, res, next) => {
    const ahora = Date.now();
    const clave = req.ip || req.socket?.remoteAddress || 'desconocido';
    let registro = clientes.get(clave);

    if (!registro || ahora >= registro.vence) {
      registro = { cuenta: 0, vence: ahora + ventanaMs };
      clientes.set(clave, registro);
    }

    registro.cuenta += 1;
    res.set('RateLimit-Limit', String(maxSolicitudes));
    res.set('RateLimit-Remaining', String(Math.max(0, maxSolicitudes - registro.cuenta)));
    res.set('RateLimit-Reset', String(Math.ceil(registro.vence / 1000)));

    if (registro.cuenta > maxSolicitudes) {
      return res.status(429).json({ mensaje: mensaje || 'Demasiadas solicitudes. Intentá nuevamente en unos minutos.' });
    }

    if (clientes.size > MAX_CLIENTES) {
      for (const [ip, datos] of clientes) {
        if (ahora >= datos.vence) clientes.delete(ip);
        if (clientes.size <= MAX_CLIENTES) break;
      }
      while (clientes.size > MAX_CLIENTES) clientes.delete(clientes.keys().next().value);
    }

    next();
  };
}

module.exports = crearLimitador;
