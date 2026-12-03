import React, { useCallback, useEffect, useRef, useState } from 'react';
import { buscarUbicacionCodigoPostal } from './enviosApi';

const GEOREF_API = 'https://apis.datos.gob.ar/georef/api/v2.0';

function extraerCodigoBase(valor) {
  const codigo = String(valor || '').toUpperCase().replace(/[\s-]/g, '');
  if (/^\d{4}$/.test(codigo)) return codigo;
  return codigo.match(/^[A-Z](\d{4})[A-Z]{0,3}$/)?.[1] || '';
}

function normalizarTexto(valor) {
  return String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();
}

function mismaUbicacion(a = {}, b = {}) {
  return normalizarTexto(a.localidad) === normalizarTexto(b.localidad)
    && normalizarTexto(a.provincia) === normalizarTexto(b.provincia);
}

export default function UbicacionCodigoPostal({ codigoPostal, localidadActual = '', provinciaActual = '', departamentoActual = '', onSeleccionar, disabled = false }) {
  const codigoPostalBase = extraerCodigoBase(codigoPostal);
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [filtroLocalidades, setFiltroLocalidades] = useState('');
  const [ubicacionSeleccionada, setUbicacionSeleccionada] = useState(null);
  const [departamentos, setDepartamentos] = useState([]);
  const [cargandoDepartamento, setCargandoDepartamento] = useState(false);
  const [errorDepartamento, setErrorDepartamento] = useState(false);
  const departamentoController = useRef(null);

  useEffect(() => {
    departamentoController.current?.abort();
    departamentoController.current = null;
    if (!codigoPostalBase) {
      setResultado(null);
      setCargando(false);
      setError('');
      setUbicacionSeleccionada(null);
      setDepartamentos([]);
      setErrorDepartamento(false);
      setFiltroLocalidades('');
      return undefined;
    }

    const controlador = new AbortController();
    setResultado(null);
    setCargando(true);
    setError('');
    setUbicacionSeleccionada(null);
    setDepartamentos([]);
    setErrorDepartamento(false);
    setFiltroLocalidades('');
    const temporizador = window.setTimeout(async () => {
      try {
        const datos = await buscarUbicacionCodigoPostal(codigoPostal, { signal: controlador.signal });
        setResultado(datos);
      } catch (consultaError) {
        if (consultaError.name !== 'AbortError') {
          setResultado(null);
          setError(consultaError.message || 'No se pudo consultar la ubicación.');
        }
      } finally {
        if (!controlador.signal.aborted) setCargando(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(temporizador);
      controlador.abort();
    };
  }, [codigoPostal, codigoPostalBase]);

  useEffect(() => () => departamentoController.current?.abort(), []);

  const consultarDepartamento = useCallback(async (ubicacion) => {
    departamentoController.current?.abort();
    const controlador = new AbortController();
    departamentoController.current = controlador;
    setDepartamentos([]);
    setErrorDepartamento(false);
    setCargandoDepartamento(true);
    try {
      const parametros = new URLSearchParams({
        nombre: ubicacion.localidad,
        provincia: ubicacion.provincia,
        max: '20',
        campos: 'nombre,provincia,departamento',
      });
      const respuesta = await fetch(`${GEOREF_API}/localidades?${parametros.toString()}`, {
        headers: { Accept: 'application/json' },
        signal: controlador.signal,
      });
      if (!respuesta.ok) throw new Error('No se pudo consultar el departamento.');
      const datos = await respuesta.json();
      const localidadBuscada = normalizarTexto(ubicacion.localidad);
      const provinciaBuscada = normalizarTexto(ubicacion.provincia);
      const departamentosUnicos = [...new Set((datos.localidades || [])
        .filter((item) => normalizarTexto(item.nombre) === localidadBuscada
          && normalizarTexto(item.provincia?.nombre) === provinciaBuscada)
        .map((item) => item.departamento?.nombre)
        .filter(Boolean))];
      setDepartamentos(departamentosUnicos);
      if (departamentosUnicos.length === 1) {
        const ubicacionConDepartamento = { ...ubicacion, departamento: departamentosUnicos[0] };
        setUbicacionSeleccionada(ubicacionConDepartamento);
        if (normalizarTexto(departamentoActual) !== normalizarTexto(departamentosUnicos[0])) {
          onSeleccionar(ubicacionConDepartamento);
        }
      }
    } catch (error) {
      if (error.name !== 'AbortError') {
        setDepartamentos([]);
        setErrorDepartamento(true);
      }
    } finally {
      if (departamentoController.current === controlador) {
        departamentoController.current = null;
        setCargandoDepartamento(false);
      }
    }
  }, [departamentoActual, onSeleccionar]);

  useEffect(() => {
    if (!resultado || !localidadActual || !provinciaActual) return;
    const coincidencia = (resultado.resultados || []).find((ubicacion) => mismaUbicacion(ubicacion, {
      localidad: localidadActual,
      provincia: provinciaActual,
    }));
    if (!coincidencia || (ubicacionSeleccionada && mismaUbicacion(ubicacionSeleccionada, coincidencia))) return;
    setUbicacionSeleccionada(coincidencia);
    void consultarDepartamento(coincidencia);
  }, [resultado, localidadActual, provinciaActual, ubicacionSeleccionada, consultarDepartamento]);

  useEffect(() => {
    if (!ubicacionSeleccionada) return;
    if (!mismaUbicacion(ubicacionSeleccionada, { localidad: localidadActual, provincia: provinciaActual })) {
      setUbicacionSeleccionada(null);
      setDepartamentos([]);
    }
  }, [localidadActual, provinciaActual, ubicacionSeleccionada]);

  const seleccionarLocalidad = async (ubicacion) => {
    setUbicacionSeleccionada(ubicacion);
    onSeleccionar({ ...ubicacion, departamento: '' });
    await consultarDepartamento(ubicacion);
  };

  const seleccionarDepartamento = (departamento) => {
    const ubicacion = { ...ubicacionSeleccionada, departamento };
    setUbicacionSeleccionada(ubicacion);
    onSeleccionar(ubicacion);
  };

  const ubicacionesVisibles = (resultado?.resultados || []).filter((ubicacion) => (
    !filtroLocalidades || normalizarTexto(`${ubicacion.localidad} ${ubicacion.provincia}`).includes(normalizarTexto(filtroLocalidades))
  ));

  if (!codigoPostalBase) {
    const ingresado = String(codigoPostal || '').replace(/[\s-]/g, '');
    if (!ingresado || ingresado.length < 4) return null;
    return <small className="postal-location-hint" role="status">Ingresá un CP de 4 dígitos o un CPA con formato de 8 caracteres.</small>;
  }

  return (
    <div className="postal-location-lookup" aria-live="polite">
      {cargando && <small role="status">Buscando localidades para el CP {codigoPostalBase}…</small>}
      {error && <small className="postal-location-error" role="status">{error}</small>}
      {!cargando && !error && resultado?.total > 0 && (
        <>
          <small>El código base {resultado.codigoPostalBase} aparece en {resultado.total.toLocaleString('es-AR')} {resultado.total === 1 ? 'localidad' : 'localidades'}. Elegí la que coincide con tu dirección:</small>
          {resultado.total > 10 && <input
            type="search"
            value={filtroLocalidades}
            onChange={(event) => setFiltroLocalidades(event.target.value)}
            placeholder="Filtrar coincidencias por localidad"
            aria-label="Filtrar localidades asociadas al código postal"
            disabled={disabled}
          />}
          <ul>
            {ubicacionesVisibles.map((ubicacion) => {
              const coincideConDireccion = mismaUbicacion(ubicacion, { localidad: localidadActual, provincia: provinciaActual });
              const estaSeleccionada = ubicacionSeleccionada && mismaUbicacion(ubicacionSeleccionada, ubicacion);
              return <li key={`${ubicacion.provincia}-${ubicacion.localidad}`}>
                <span><strong>{ubicacion.localidad}</strong><small>{ubicacion.provincia}</small></span>
                <button type="button" disabled={disabled || coincideConDireccion || estaSeleccionada} onClick={() => void seleccionarLocalidad(ubicacion)}>
                  {estaSeleccionada || coincideConDireccion ? 'Ubicación confirmada ✓' : 'Usar ubicación'}
                </button>
              </li>;
            })}
            {!ubicacionesVisibles.length && <li><small>No hay localidades que coincidan con ese filtro.</small></li>}
          </ul>
          {ubicacionSeleccionada && mismaUbicacion(ubicacionSeleccionada, { localidad: localidadActual, provincia: provinciaActual })
            && <small className="postal-location-confirmation" role="status">Localidad y provincia confirmadas en los campos de dirección.</small>}
          {resultado.truncado && <small>Hay más coincidencias; el catálogo muestra las primeras {resultado.resultados.length}.</small>}
          {ubicacionSeleccionada && mismaUbicacion(ubicacionSeleccionada, { localidad: localidadActual, provincia: provinciaActual }) && <>
            {cargandoDepartamento && <small role="status">Buscando departamento…</small>}
            {!cargandoDepartamento && departamentos.length === 1 && <small className="postal-location-department">Departamento: {departamentos[0]}</small>}
            {!cargandoDepartamento && departamentos.length > 1 && <div className="postal-department-options">
              <small>Elegí el departamento que corresponde:</small>
              {departamentos.map((departamento) => {
                const seleccionado = normalizarTexto(departamentoActual) === normalizarTexto(departamento);
                return <button type="button" key={departamento} disabled={disabled} aria-pressed={seleccionado} className={seleccionado ? 'is-selected' : ''} onClick={() => seleccionarDepartamento(departamento)}>
                  {departamento}{seleccionado ? ' ✓' : ''}
                </button>;
              })}
              {departamentos.some((departamento) => normalizarTexto(departamentoActual) === normalizarTexto(departamento))
                && <small className="postal-location-confirmation" role="status">Departamento confirmado.</small>}
            </div>}
            {!cargandoDepartamento && !departamentos.length && <small className="postal-location-department">
              {errorDepartamento
                ? 'La localidad y provincia están identificadas; no se pudo consultar el departamento ahora.'
                : 'La localidad y provincia están identificadas; no encontramos un departamento asociado en Georef.'}
            </small>}
          </>}
          <small>Para CPA alfanuméricos se busca por sus 4 dígitos centrales; la zona exacta de las 3 letras finales se verifica por dirección en <a href="https://www.correoargentino.com.ar/formularios/cpa" target="_blank" rel="noreferrer">Correo Argentino</a>.</small>
        </>
      )}
      {!cargando && !error && resultado?.total === 0 && <small>No encontramos localidades para ese CP en el catálogo. Revisá el código postal o consultá el CPA exacto en Correo Argentino.</small>}
    </div>
  );
}
