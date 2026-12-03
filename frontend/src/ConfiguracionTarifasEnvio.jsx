import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import API_URL from './config';

const FILA_VACIA = { prefijoCodigoPostal: '', zona: '', costo: '' };
const CODIGOS_POR_PAGINA = 50;
const PROVINCIAS_CPA = [
  ['A', 'Salta'], ['B', 'Buenos Aires'], ['C', 'Ciudad Autónoma de Buenos Aires'], ['D', 'San Luis'],
  ['E', 'Entre Ríos'], ['F', 'La Rioja'], ['G', 'Santiago del Estero'], ['H', 'Chaco'],
  ['J', 'San Juan'], ['K', 'Catamarca'], ['L', 'La Pampa'], ['M', 'Mendoza'], ['N', 'Misiones'],
  ['P', 'Formosa'], ['Q', 'Neuquén'], ['R', 'Río Negro'], ['S', 'Santa Fe'], ['T', 'Tucumán'],
  ['U', 'Chubut'], ['V', 'Tierra del Fuego'], ['W', 'Corrientes'], ['X', 'Córdoba'],
  ['Y', 'Jujuy'], ['Z', 'Santa Cruz'],
];

function provinciaDesdeCPA(prefijo) {
  const letra = String(prefijo || '').trim().toUpperCase().replace(/[\s-]/g, '').charAt(0);
  return PROVINCIAS_CPA.find(([codigo]) => codigo === letra)?.[1] || '';
}

export default function ConfiguracionTarifasEnvio({ token }) {
  const [tarifas, setTarifas] = useState([]);
  const [costoGeneral, setCostoGeneral] = useState('');
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [catalogoAbierto, setCatalogoAbierto] = useState(false);
  const [codigosPostales, setCodigosPostales] = useState([]);
  const [provinciasCatalogo, setProvinciasCatalogo] = useState([]);
  const [busquedaCP, setBusquedaCP] = useState('');
  const [provinciaCP, setProvinciaCP] = useState('');
  const [paginaCP, setPaginaCP] = useState(1);
  const [totalCP, setTotalCP] = useState(0);
  const [cargandoCP, setCargandoCP] = useState(false);
  const [errorCP, setErrorCP] = useState('');

  const cargar = useCallback(async () => {
    try {
      const respuesta = await fetch(`${API_URL}/envios/tarifas`, { headers: { Authorization: `Bearer ${token}` } });
      const datos = await respuesta.json().catch(() => ({}));
      if (!respuesta.ok) throw new Error(datos.mensaje || 'No se pudieron cargar las tarifas.');
      const tarifasGuardadas = Array.isArray(datos) ? datos : datos.tarifas;
      setTarifas((Array.isArray(tarifasGuardadas) ? tarifasGuardadas : []).map((tarifa) => ({ ...tarifa, costo: String(tarifa.costo ?? '') })));
      setCostoGeneral(datos && !Array.isArray(datos) && datos.costoGeneral !== null && datos.costoGeneral !== undefined ? String(datos.costoGeneral) : '');
    } catch (error) { toast.error(error.message); }
    finally { setCargando(false); }
  }, [token]);

  useEffect(() => { cargar(); }, [cargar]);

  useEffect(() => {
    if (!catalogoAbierto) return undefined;
    const controlador = new AbortController();
    const temporizador = window.setTimeout(async () => {
      setCargandoCP(true);
      setErrorCP('');
      try {
        const parametros = new URLSearchParams({ pagina: String(paginaCP), busqueda: busquedaCP, provincia: provinciaCP });
        const respuesta = await fetch(`${API_URL}/envios/codigos-postales?${parametros.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controlador.signal,
        });
        const datos = await respuesta.json().catch(() => ({}));
        if (!respuesta.ok) throw new Error(datos.mensaje || 'No se pudo cargar el catálogo de códigos postales.');
        setCodigosPostales(datos.resultados || []);
        setProvinciasCatalogo(datos.provincias || []);
        setTotalCP(Number(datos.total || 0));
      } catch (error) {
        if (error.name !== 'AbortError') setErrorCP(error.message || 'No se pudo cargar el catálogo.');
      } finally {
        if (!controlador.signal.aborted) setCargandoCP(false);
      }
    }, busquedaCP ? 250 : 0);

    return () => {
      window.clearTimeout(temporizador);
      controlador.abort();
    };
  }, [catalogoAbierto, busquedaCP, provinciaCP, paginaCP, token]);

  const editar = (index, campo, valor) => setTarifas((actuales) => actuales.map((tarifa, i) => i === index ? { ...tarifa, [campo]: valor } : tarifa));

  const guardar = async () => {
    const filas = tarifas.filter((tarifa) => tarifa.prefijoCodigoPostal || tarifa.zona || tarifa.costo !== '')
      .map((tarifa) => ({ ...tarifa, prefijoCodigoPostal: String(tarifa.prefijoCodigoPostal || '').toUpperCase().replace(/[\s-]/g, ''), costo: Number(tarifa.costo) }));
    if (filas.some((tarifa) => !tarifa.prefijoCodigoPostal || !Number.isFinite(tarifa.costo) || tarifa.costo < 0)) {
      toast.error('Completá el prefijo postal y un costo válido en cada fila.');
      return;
    }
    if (costoGeneral !== '' && (!Number.isFinite(Number(costoGeneral)) || Number(costoGeneral) < 0)) {
      toast.error('Ingresá un costo general válido o dejalo vacío para desactivarlo.');
      return;
    }
    setGuardando(true);
    try {
      const respuesta = await fetch(`${API_URL}/envios/tarifas`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ tarifas: filas, costoGeneral: costoGeneral === '' ? null : Number(costoGeneral) }),
      });
      const datos = await respuesta.json().catch(() => ({}));
      if (!respuesta.ok) throw new Error(datos.mensaje || 'No se pudieron guardar las tarifas.');
      setTarifas((datos.tarifas || []).map((tarifa) => ({ ...tarifa, costo: String(tarifa.costo ?? '') })));
      setCostoGeneral(datos.costoGeneral !== null && datos.costoGeneral !== undefined ? String(datos.costoGeneral) : '');
      toast.success(datos.mensaje || 'Tarifas guardadas.');
    } catch (error) { toast.error(error.message); }
    finally { setGuardando(false); }
  };

  if (cargando) return <section className="admin-section envio-admin-config"><p role="status">Cargando tarifas de envío…</p></section>;
  return <section className="admin-section envio-admin-config">
    <div className="envio-panel-heading">
      <h3>Tarifas de envío</h3>
      <p>Configurá un costo general para cubrir todo el país y agregá reglas por prefijo postal solo para las zonas con otro precio. Si coinciden varias reglas, se aplica el prefijo más específico.</p>
    </div>
    <div className="envio-general-tariff">
      <label>Costo general para todo el país ($)<input type="number" min="0" step="0.01" value={costoGeneral} placeholder="Dejá vacío para desactivarlo" onChange={(event) => setCostoGeneral(event.target.value)} /></label>
      <small>Se aplica a cualquier código postal sin una regla específica, incluidos los CPA alfanuméricos. No necesitás cargar cada localidad.</small>
    </div>
    <div className="envio-tariff-list">
      {tarifas.map((tarifa, index) => <div className="envio-form-grid envio-tariff-row" key={`${tarifa.prefijoCodigoPostal || 'nuevo'}-${index}`}>
        <label>Prefijo de código postal<input maxLength="8" value={tarifa.prefijoCodigoPostal || ''} placeholder="Ej. J o J5400" onChange={(event) => editar(index, 'prefijoCodigoPostal', event.target.value.toUpperCase())} />
          {provinciaDesdeCPA(tarifa.prefijoCodigoPostal) ? <small className="envio-cpa-province">CPA de {provinciaDesdeCPA(tarifa.prefijoCodigoPostal)}</small> : tarifa.prefijoCodigoPostal && /^\d/.test(tarifa.prefijoCodigoPostal) ? <small className="envio-cpa-province">Código numérico anterior; no permite deducir la provincia con certeza.</small> : null}
        </label>
        <label>Zona o descripción<input maxLength="80" value={tarifa.zona || ''} placeholder="Ej. CABA" onChange={(event) => editar(index, 'zona', event.target.value)} /></label>
        <label>Costo del envío ($)<input type="number" min="0" step="0.01" value={tarifa.costo} onChange={(event) => editar(index, 'costo', event.target.value)} /></label>
        <button type="button" className="envio-tariff-remove" onClick={() => setTarifas((actuales) => actuales.filter((_, i) => i !== index))}>Quitar</button>
      </div>)}
      {!tarifas.length && <p>No hay tarifas cargadas. Agregá las zonas donde entregás antes de habilitar compras con envío.</p>}
    </div>
    <details className="envio-geography-reference" onToggle={(event) => setCatalogoAbierto(event.currentTarget.open)}>
      <summary>Códigos postales por localidad</summary>
      <p>Este catálogo es solo de consulta: muestra el código postal base de 4 dígitos y su localidad/provincia. No carga ni modifica tarifas de envío.</p>
      <div className="envio-postal-filters">
        <label>Buscar por código, localidad o provincia<input type="search" value={busquedaCP} onChange={(event) => { setBusquedaCP(event.target.value); setPaginaCP(1); }} placeholder="Ej. 5400, San Juan o Caucete" /></label>
        <label>Provincia<select value={provinciaCP} onChange={(event) => { setProvinciaCP(event.target.value); setPaginaCP(1); }}>
          <option value="">Todas las provincias</option>
          {provinciasCatalogo.map((provincia) => <option key={provincia} value={provincia}>{provincia}</option>)}
        </select></label>
      </div>
      {cargandoCP && <p role="status">Cargando códigos postales…</p>}
      {errorCP && <p className="envio-geography-error" role="status">{errorCP}</p>}
      {!cargandoCP && !errorCP && <>
        <p className="envio-postal-count">{totalCP ? `Mostrando ${(paginaCP - 1) * CODIGOS_POR_PAGINA + 1}–${Math.min(paginaCP * CODIGOS_POR_PAGINA, totalCP)} de ${totalCP.toLocaleString('es-AR')} registros` : 'No hay códigos postales para esos filtros.'}</p>
        <div className="envio-locality-table-wrap"><table className="envio-locality-table"><thead><tr><th>Código postal</th><th>Localidad</th><th>Provincia</th></tr></thead><tbody>
          {codigosPostales.map((fila, index) => <tr key={`${fila.codigoPostal}-${fila.localidad}-${fila.provincia}-${index}`}><td><b>{fila.codigoPostal}</b></td><td>{fila.localidad}</td><td>{fila.provincia}</td></tr>)}
          {!codigosPostales.length && <tr><td colSpan="3">No hay coincidencias.</td></tr>}
        </tbody></table></div>
        <div className="envio-postal-pagination">
          <button type="button" disabled={paginaCP <= 1 || cargandoCP} onClick={() => setPaginaCP((pagina) => Math.max(1, pagina - 1))}>Anterior</button>
          <span>Página {paginaCP} de {Math.max(1, Math.ceil(totalCP / CODIGOS_POR_PAGINA))}</span>
          <button type="button" disabled={paginaCP >= Math.ceil(totalCP / CODIGOS_POR_PAGINA) || cargandoCP} onClick={() => setPaginaCP((pagina) => pagina + 1)}>Siguiente</button>
        </div>
      </>}
      <small>Listado de referencia basado en <a href="https://github.com/androdron/localidades_AR" target="_blank" rel="noreferrer">localidades_AR</a>. El CPA completo puede variar por calle y altura; verificá el dato exacto en <a href="https://www.correoargentino.com.ar/formularios/cpa" target="_blank" rel="noreferrer">Correo Argentino</a>.</small>
    </details>
    <div className="envio-quote-actions">
      <button type="button" onClick={() => setTarifas((actuales) => [...actuales, { ...FILA_VACIA }])}>Agregar zona</button>
      <button type="button" disabled={guardando} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar tarifas'}</button>
    </div>
  </section>;
}
