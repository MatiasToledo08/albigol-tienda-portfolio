const ConfiguracionEnvio = require('../models/ConfiguracionEnvio');

function normalizarCodigoPostal(valor) {
  return String(valor || '').toUpperCase().replace(/[\s-]/g, '');
}

function coincidePrefijoPostal(codigoPostal, prefijoPostal) {
  const codigo = normalizarCodigoPostal(codigoPostal);
  const prefijo = normalizarCodigoPostal(prefijoPostal);
  if (codigo.startsWith(prefijo)) return true;
  const digitos = codigo.replace(/\D/g, '');
  return /^\d+$/.test(prefijo) && digitos.startsWith(prefijo);
}

function normalizarDireccionEnvio(valor, { domicilioRequerido = true } = {}) {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) {
    return { error: 'Completá los datos de la dirección de envío.' };
  }

  const direccion = {
    calle: String(valor.calle || '').trim().replace(/\s+/g, ' '),
    numero: String(valor.numero || '').trim().replace(/\s+/g, ' '),
    pisoDepartamento: String(valor.pisoDepartamento || '').trim().replace(/\s+/g, ' '),
    departamento: String(valor.departamento || '').trim().replace(/\s+/g, ' '),
    localidad: String(valor.localidad || '').trim().replace(/\s+/g, ' '),
    provincia: String(valor.provincia || '').trim().replace(/\s+/g, ' '),
    codigoPostal: normalizarCodigoPostal(valor.codigoPostal),
    telefono: String(valor.telefono || '').trim().replace(/\s+/g, ' '),
    referencias: String(valor.referencias || '').trim().replace(/\s+/g, ' '),
  };

  if (domicilioRequerido && (direccion.calle.length < 2 || direccion.calle.length > 120)) return { error: 'Ingresá una calle de entre 2 y 120 caracteres.' };
  if (!domicilioRequerido && direccion.calle.length > 120) return { error: 'La calle no puede superar 120 caracteres.' };
  if (domicilioRequerido && !direccion.numero) return { error: 'Ingresá la altura de la dirección.' };
  if (direccion.numero.length > 20) return { error: 'La altura no puede superar 20 caracteres.' };
  if (direccion.pisoDepartamento.length > 40) return { error: 'El piso/departamento no puede superar 40 caracteres.' };
  if (direccion.departamento.length > 100) return { error: 'El departamento/partido no puede superar 100 caracteres.' };
  if (direccion.localidad.length < 2 || direccion.localidad.length > 100) return { error: 'Ingresá una localidad válida.' };
  if (direccion.provincia.length < 2 || direccion.provincia.length > 100) return { error: 'Ingresá una provincia válida.' };
  if (!/^[A-Z0-9]{4,8}$/.test(direccion.codigoPostal)) return { error: 'Ingresá un código postal argentino válido (4 a 8 letras o números).' };
  if (direccion.telefono.length > 30) return { error: 'El teléfono no puede superar 30 caracteres.' };
  if (direccion.referencias.length > 180) return { error: 'Las referencias no pueden superar 180 caracteres.' };

  return { direccion };
}

async function cotizarEnvio(codigoPostal) {
  const codigo = normalizarCodigoPostal(codigoPostal);
  if (!/^[A-Z0-9]{4,8}$/.test(codigo)) return null;
  const configuracion = await ConfiguracionEnvio.findOne({ clave: 'envios' }).lean();
  const tarifa = (configuracion?.tarifas || [])
    .filter((opcion) => coincidePrefijoPostal(codigo, opcion.prefijoCodigoPostal))
    .sort((a, b) => normalizarCodigoPostal(b.prefijoCodigoPostal).length - normalizarCodigoPostal(a.prefijoCodigoPostal).length)[0];
  if (tarifa) {
    return {
      codigoPostal: codigo,
      prefijoCodigoPostal: normalizarCodigoPostal(tarifa.prefijoCodigoPostal),
      zona: tarifa.zona || '',
      costo: Number(tarifa.costo),
    };
  }
  if (configuracion?.costoGeneral === null || configuracion?.costoGeneral === undefined || !Number.isFinite(Number(configuracion.costoGeneral))) return null;
  return {
    codigoPostal: codigo,
    prefijoCodigoPostal: '',
    zona: 'Nacional',
    costo: Number(configuracion.costoGeneral),
  };
}

module.exports = { normalizarCodigoPostal, coincidePrefijoPostal, normalizarDireccionEnvio, cotizarEnvio };
