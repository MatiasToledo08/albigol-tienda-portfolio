const fs = require('fs/promises');
const path = require('path');

const archivoCatalogo = path.join(__dirname, '..', 'data', 'codigos-postales-argentina.csv');
let catalogoEnMemoria = null;

function parsearLineaCsv(linea) {
  const campos = [];
  let campo = '';
  let entreComillas = false;

  for (let indice = 0; indice < linea.length; indice += 1) {
    const caracter = linea[indice];
    if (caracter === '"' && entreComillas && linea[indice + 1] === '"') {
      campo += '"';
      indice += 1;
    } else if (caracter === '"') {
      entreComillas = !entreComillas;
    } else if (caracter === ',' && !entreComillas) {
      campos.push(campo);
      campo = '';
    } else {
      campo += caracter;
    }
  }

  campos.push(campo);
  return campos;
}

function normalizarBusqueda(valor) {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .trim();
}

async function cargarCatalogo() {
  if (catalogoEnMemoria) return catalogoEnMemoria;

  const contenido = await fs.readFile(archivoCatalogo, 'utf8');
  const lineas = contenido.split(/\r?\n/).filter(Boolean);
  if (lineas.length < 2) throw new Error('El archivo del catálogo postal está vacío.');

  const encabezados = parsearLineaCsv(lineas[0]).map((campo) => campo.trim().toLowerCase());
  const indiceProvincia = encabezados.indexOf('provincia');
  const indiceLocalidad = encabezados.indexOf('localidad');
  const indiceCodigoPostal = encabezados.indexOf('cp');
  if ([indiceProvincia, indiceLocalidad, indiceCodigoPostal].some((indice) => indice < 0)) {
    throw new Error('El archivo del catálogo postal no tiene las columnas esperadas.');
  }

  const registros = [];
  for (const linea of lineas.slice(1)) {
    const campos = parsearLineaCsv(linea);
    const provincia = String(campos[indiceProvincia] || '').trim();
    const localidad = String(campos[indiceLocalidad] || '').trim();
    const codigoPostal = String(campos[indiceCodigoPostal] || '').trim();
    if (!provincia || !localidad || !/^\d{4}$/.test(codigoPostal)) continue;

    registros.push({
      codigoPostal,
      localidad,
      provincia,
      busqueda: normalizarBusqueda(`${codigoPostal} ${localidad} ${provincia}`),
    });
  }

  if (!registros.length) throw new Error('No se encontraron códigos postales válidos en el catálogo.');

  registros.sort((a, b) => a.provincia.localeCompare(b.provincia, 'es')
    || a.localidad.localeCompare(b.localidad, 'es')
    || a.codigoPostal.localeCompare(b.codigoPostal));

  catalogoEnMemoria = {
    registros,
    provincias: [...new Set(registros.map((registro) => registro.provincia))].sort((a, b) => a.localeCompare(b, 'es')),
  };
  return catalogoEnMemoria;
}

async function buscarCodigosPostales({ busqueda = '', provincia = '', pagina = 1, porPagina = 50 } = {}) {
  const catalogo = await cargarCatalogo();
  const texto = normalizarBusqueda(busqueda);
  const provinciaSeleccionada = normalizarBusqueda(provincia);
  const resultados = catalogo.registros.filter((registro) => (
    (!provinciaSeleccionada || normalizarBusqueda(registro.provincia) === provinciaSeleccionada)
    && (!texto || registro.busqueda.includes(texto))
  ));

  const total = resultados.length;
  const paginaSegura = Math.max(1, Math.min(Number.parseInt(pagina, 10) || 1, Math.max(1, Math.ceil(total / porPagina))));
  const inicio = (paginaSegura - 1) * porPagina;

  return {
    resultados: resultados.slice(inicio, inicio + porPagina).map(({ codigoPostal, localidad, provincia: nombreProvincia }) => ({
      codigoPostal,
      localidad,
      provincia: nombreProvincia,
    })),
    provincias: catalogo.provincias,
    total,
    pagina: paginaSegura,
    porPagina,
  };
}

function codigoPostalBase(valor) {
  const codigo = String(valor || '').toUpperCase().replace(/[\s-]/g, '');
  if (/^\d{4}$/.test(codigo)) return codigo;
  const coincidenciaCPA = codigo.match(/^[A-Z](\d{4})[A-Z]{0,3}$/);
  return coincidenciaCPA?.[1] || '';
}

async function buscarLocalidadesPorCodigoPostal(valor) {
  const codigoBase = codigoPostalBase(valor);
  if (!codigoBase) return null;

  const catalogo = await cargarCatalogo();
  const localidadesUnicas = new Map();
  for (const registro of catalogo.registros) {
    if (registro.codigoPostal !== codigoBase) continue;
    const clave = `${normalizarBusqueda(registro.provincia)}|${normalizarBusqueda(registro.localidad)}`;
    if (!localidadesUnicas.has(clave)) {
      localidadesUnicas.set(clave, { localidad: registro.localidad, provincia: registro.provincia });
    }
  }

  const resultados = [...localidadesUnicas.values()].sort((a, b) => a.provincia.localeCompare(b.provincia, 'es')
    || a.localidad.localeCompare(b.localidad, 'es'));
  return {
    codigoPostalBase: codigoBase,
    total: resultados.length,
    resultados: resultados.slice(0, 250),
    truncado: resultados.length > 250,
  };
}

module.exports = { buscarCodigosPostales, buscarLocalidadesPorCodigoPostal };
