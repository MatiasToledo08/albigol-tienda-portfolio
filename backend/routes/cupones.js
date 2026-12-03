const express = require("express");
const router = express.Router();
const Cupon = require("../models/Cupon");
const authMiddleware = require('../middleware/authMiddleware');
const adminMiddleware = require('../middleware/adminMiddleware');
const crearLimitador = require('../middleware/rateLimit');
const limitarValidacion = crearLimitador({ ventanaMs: 5 * 60 * 1000, maxSolicitudes: 30 });
const { obtenerPrograma, obtenerProgreso } = require('../services/recompensas');

function codigoNormalizado(valor) {
  return String(valor || '').trim().toUpperCase();
}

// La administración de cupones siempre requiere rol admin verificado en DB.
router.get("/", authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const cupones = await Cupon.find({ tipo: { $ne: 'fidelidad' } }).sort({ codigo: 1 });
    res.json(cupones);
  } catch (error) {
    res.status(500).json({ mensaje: "Error al obtener cupones" });
  }
});

router.get('/recompensas/configuracion', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const programa = await obtenerPrograma();
    res.json(programa);
  } catch (error) {
    res.status(500).json({ mensaje: 'No se pudo cargar la configuración de recompensas.' });
  }
});

router.put('/recompensas/configuracion', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const comprasNecesarias = Number(req.body.comprasNecesarias);
    const descuento = Number(req.body.descuento);
    const vigenciaDias = Number(req.body.vigenciaDias);
    const activo = req.body.activo === true;
    if (!Number.isInteger(comprasNecesarias) || comprasNecesarias < 2 || comprasNecesarias > 20
      || !Number.isInteger(descuento) || descuento < 1 || descuento > 99
      || !Number.isInteger(vigenciaDias) || vigenciaDias < 1 || vigenciaDias > 365) {
      return res.status(400).json({ mensaje: 'Revisá las compras necesarias, el descuento y la vigencia.' });
    }

    const actual = await obtenerPrograma();
    const reiniciarProgreso = comprasNecesarias !== actual.comprasNecesarias || (!actual.activo && activo);
    actual.comprasNecesarias = comprasNecesarias;
    actual.descuento = descuento;
    actual.vigenciaDias = vigenciaDias;
    actual.activo = activo;
    if (reiniciarProgreso) actual.fechaInicio = new Date();
    await actual.save();
    res.json(actual);
  } catch (error) {
    res.status(500).json({ mensaje: 'No se pudo guardar la configuración de recompensas.' });
  }
});

router.get('/recompensas/mi-progreso', authMiddleware, async (req, res) => {
  try {
    res.json(await obtenerProgreso(req.usuarioId));
  } catch (error) {
    res.status(500).json({ mensaje: 'No se pudo cargar tu progreso de recompensas.' });
  }
});

// 🔹 Crear un nuevo cupón
router.post("/", authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { codigo, descuento, fechaExpiracion, activo } = req.body;
    const porcentaje = Number(descuento);
    if (!/^[A-Z0-9_-]{2,30}$/.test(codigoNormalizado(codigo)) || !Number.isFinite(porcentaje) || porcentaje < 1 || porcentaje > 99) {
      return res.status(400).json({ mensaje: 'Ingresá un código y un descuento entre 1% y 99%.' });
    }
    const vence = fechaExpiracion ? new Date(`${fechaExpiracion}T23:59:59.999`) : undefined;
    if (fechaExpiracion && (Number.isNaN(vence.getTime()) || vence < new Date())) {
      return res.status(400).json({ mensaje: 'La fecha de vencimiento no es válida.' });
    }
    const nuevoCupon = new Cupon({ codigo: codigoNormalizado(codigo), descuento: porcentaje, fechaExpiracion: vence, activo });
    await nuevoCupon.save();
    res.status(201).json({ mensaje: "Cupón creado con éxito", cupon: nuevoCupon });
  } catch (error) {
    const status = error.code === 11000 ? 409 : 500;
    res.status(status).json({ mensaje: status === 409 ? 'Ese código ya existe.' : 'Error al crear cupón' });
  }
});

// 🔹 Validar cupón por código
router.get("/validar/:codigo", limitarValidacion, authMiddleware, async (req, res) => {
  try {
    const cupon = await Cupon.findOne({ codigo: codigoNormalizado(req.params.codigo), activo: true });
    if (!cupon) return res.status(404).json({ mensaje: "Cupón no válido" });

    if (cupon.usuario && String(cupon.usuario) !== String(req.usuarioId)) {
      return res.status(403).json({ mensaje: 'Este cupón pertenece a otra cuenta.' });
    }
    if (cupon.tipo === 'fidelidad' && cupon.canjeadaEn) {
      return res.status(400).json({ mensaje: 'Este cupón de recompensa ya fue utilizado.' });
    }

    if (cupon.fechaExpiracion && new Date() > cupon.fechaExpiracion) {
      return res.status(400).json({ mensaje: "Cupón expirado" });
    }

    res.json({ valido: true, codigo: cupon.codigo, descuento: cupon.descuento, tipo: cupon.tipo });
  } catch (error) {
    res.status(500).json({ mensaje: "Error al validar cupón" });
  }
});

// 🔹 Eliminar cupón
router.delete("/:id", authMiddleware, adminMiddleware, async (req, res) => {
  try {
    await Cupon.findByIdAndDelete(req.params.id);
    res.json({ mensaje: "Cupón eliminado con éxito" });
  } catch (error) {
    res.status(500).json({ mensaje: "Error al eliminar cupón" });
  }
});

module.exports = router;
