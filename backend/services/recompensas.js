const crypto = require('crypto');
const Cupon = require('../models/Cupon');
const Orden = require('../models/Orden');
const ProgramaRecompensas = require('../models/ProgramaRecompensas');

const PROGRAMA_ID = 'albigol';

async function obtenerPrograma(fechaInicioInicial = new Date()) {
  let programa = await ProgramaRecompensas.findById(PROGRAMA_ID);
  if (programa) return programa;

  try {
    programa = await ProgramaRecompensas.create({ _id: PROGRAMA_ID, fechaInicio: fechaInicioInicial });
  } catch (error) {
    if (error.code !== 11000) throw error;
    programa = await ProgramaRecompensas.findById(PROGRAMA_ID);
  }
  return programa;
}

function crearCodigoRecompensa() {
  return `ALBI-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

async function obtenerProgreso(usuarioId) {
  const programa = await obtenerPrograma();
  await asegurarRecompensas(usuarioId);
  const comprasAprobadas = programa.activo
    ? await Orden.countDocuments({
      usuario: usuarioId,
      paymentStatus: 'approved',
      fecha: { $gte: programa.fechaInicio },
    })
    : 0;
  const comprasDelCiclo = comprasAprobadas % programa.comprasNecesarias;
  const cupones = await Cupon.find({ usuario: usuarioId, tipo: 'fidelidad' })
    .sort({ createdAt: -1 })
    .select('codigo descuento fechaExpiracion activo canjeadaEn rewardPurchaseCount createdAt');

  return {
    activo: programa.activo,
    comprasNecesarias: programa.comprasNecesarias,
    descuento: programa.descuento,
    vigenciaDias: programa.vigenciaDias,
    comprasAprobadas,
    progreso: comprasDelCiclo,
    comprasRestantes: programa.activo ? programa.comprasNecesarias - comprasDelCiclo : 0,
    cupones,
  };
}

async function asegurarRecompensas(usuarioId) {
  try {
    const programa = await obtenerPrograma(new Date(Date.now() - 5 * 60 * 1000));
    if (!programa.activo) return null;

    const filtroOrdenes = {
      usuario: usuarioId,
      paymentStatus: 'approved',
      fecha: { $gte: programa.fechaInicio },
    };
    const comprasAprobadas = await Orden.countDocuments(filtroOrdenes);
    let ultimaRecompensa = null;

    for (let numeroCompra = programa.comprasNecesarias; numeroCompra <= comprasAprobadas; numeroCompra += programa.comprasNecesarias) {
      const rewardKey = `${usuarioId}:${programa.fechaInicio.getTime()}:${numeroCompra}`;
      const expiracion = new Date(Date.now() + programa.vigenciaDias * 24 * 60 * 60 * 1000);
      const compraQueGenero = await Orden.findOne({
        ...filtroOrdenes,
      }).sort({ fecha: 1, _id: 1 }).skip(numeroCompra - 1).select('_id');
      if (!compraQueGenero) continue;
      let cupon = await Cupon.findOne({ rewardKey });

      if (cupon) {
        if (!cupon.canjeadaEn && !cupon.activo) {
          cupon.activo = true;
          cupon.fechaExpiracion = expiracion;
          cupon.ordenOrigen = compraQueGenero._id;
          await cupon.save();
          if (numeroCompra === comprasAprobadas) ultimaRecompensa = cupon;
        }
        continue;
      }

      try {
        cupon = await Cupon.create({
          codigo: crearCodigoRecompensa(),
          descuento: programa.descuento,
          fechaExpiracion: expiracion,
          activo: true,
          tipo: 'fidelidad',
          usuario: usuarioId,
          rewardKey,
          rewardProgramStart: programa.fechaInicio,
          rewardPurchaseCount: numeroCompra,
          ordenOrigen: compraQueGenero._id,
        });
        if (numeroCompra === comprasAprobadas) ultimaRecompensa = cupon;
      } catch (error) {
        if (error.code !== 11000) throw error;
        cupon = await Cupon.findOne({ rewardKey });
        if (cupon && numeroCompra === comprasAprobadas) ultimaRecompensa = cupon;
      }
    }

    return ultimaRecompensa;
  } catch (error) {
    console.error('No se pudo actualizar el programa de recompensas:', error.message);
    return null;
  }
}

async function anularRecompensasFueraDeProgreso(usuarioId) {
  try {
    const programa = await obtenerPrograma();
    const comprasAprobadas = await Orden.countDocuments({
      usuario: usuarioId,
      paymentStatus: 'approved',
      fecha: { $gte: programa.fechaInicio },
    });
    await Cupon.updateMany({
      usuario: usuarioId,
      tipo: 'fidelidad',
      rewardProgramStart: programa.fechaInicio,
      rewardPurchaseCount: { $gt: comprasAprobadas },
      canjeadaEn: null,
    }, { $set: { activo: false } });
  } catch (error) {
    console.error('No se pudieron actualizar las recompensas después de un reintegro:', error.message);
  }
}

module.exports = { obtenerPrograma, obtenerProgreso, asegurarRecompensas, anularRecompensasFueraDeProgreso };
