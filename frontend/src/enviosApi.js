import API_URL from './config';

export async function cotizarEnvio(codigoPostal, { signal } = {}) {
  const url = new URL(`${API_URL}/envios/cotizar`);
  url.searchParams.set('codigoPostal', String(codigoPostal || ''));
  const respuesta = await fetch(url, { headers: { Accept: 'application/json' }, signal });
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw new Error(datos.mensaje || 'No se pudo consultar la tarifa configurada para este código postal.');
  return datos;
}

export async function buscarUbicacionCodigoPostal(codigoPostal, { signal } = {}) {
  const url = new URL(`${API_URL}/envios/ubicacion-codigo-postal`);
  url.searchParams.set('codigoPostal', String(codigoPostal || ''));
  const respuesta = await fetch(url, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
    },
    signal,
  });
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw new Error(datos.mensaje || 'No se pudo identificar la ubicación de este código postal.');
  return datos;
}
