import React, { useEffect, useMemo, useRef, useState } from 'react';
import { cotizarEnvio } from './enviosApi';

function textoNormalizado(valor) {
  return String(valor || '').trim().replace(/\s+/g, ' ');
}

function crearResumenDestino(destino, codigoPostal) {
  const domicilio = `${destino.calle} ${destino.numero}`.trim();
  const piso = destino.pisoDepartamento ? `Piso/depto. ${destino.pisoDepartamento}` : '';
  const localidad = destino.localidad
    ? `${destino.localidad}${destino.departamento ? ` (Dpto. ${destino.departamento})` : ''}`
    : '';
  return [domicilio, piso, localidad, destino.provincia, `CP ${codigoPostal}`].filter(Boolean).join(' · ');
}

export default function CotizadorEnvios({ postalCode = '', destination = {}, disabled = false, onSelect }) {
  const [quote, setQuote] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const quoteController = useRef(null);
  const addressPostalCode = useMemo(() => String(postalCode || '').toUpperCase().replace(/[\s-]/g, ''), [postalCode]);
  const destino = useMemo(() => ({
    calle: textoNormalizado(destination.calle),
    numero: textoNormalizado(destination.numero),
    pisoDepartamento: textoNormalizado(destination.pisoDepartamento),
    departamento: textoNormalizado(destination.departamento),
    localidad: textoNormalizado(destination.localidad),
    provincia: textoNormalizado(destination.provincia),
    codigoPostal: addressPostalCode,
  }), [destination, addressPostalCode]);
  const destinationKey = JSON.stringify(destino);
  const destinationSummary = crearResumenDestino(destino, addressPostalCode);

  useEffect(() => {
    quoteController.current?.abort();
    quoteController.current = null;
    setQuote(null);
    setError('');
    setLoading(false);
    onSelect?.(null);
    return () => {
      quoteController.current?.abort();
      quoteController.current = null;
    };
  }, [addressPostalCode, destinationKey, onSelect]);

  const calcular = async () => {
    if (!/^[A-Z0-9]{4,8}$/.test(addressPostalCode)) {
      setQuote(null);
      onSelect?.(null);
      setError('Ingresá un código postal válido en tu dirección.');
      return;
    }
    if (!destino.calle || !destino.numero || !destino.localidad || !destino.provincia) {
      setQuote(null);
      onSelect?.(null);
      setError('Completá la calle, altura, localidad y provincia antes de calcular el envío.');
      return;
    }

    quoteController.current?.abort();
    const controlador = new AbortController();
    quoteController.current = controlador;
    setLoading(true);
    setError('');
    try {
      const tarifa = await cotizarEnvio(addressPostalCode, { signal: controlador.signal });
      if (controlador.signal.aborted) return;
      const nuevaCotizacion = {
        postalCodeDestination: addressPostalCode,
        addressPostalCode,
        addressKey: destinationKey,
        destination: destino,
        destinationSummary,
        productType: 'ENVIO_DOMICILIO',
        productName: 'Envío a domicilio',
        price: Number(tarifa.costo),
        zone: tarifa.zona || '',
        prefijoCodigoPostal: tarifa.prefijoCodigoPostal || '',
      };
      if (!Number.isFinite(nuevaCotizacion.price) || nuevaCotizacion.price < 0) {
        throw new Error('La tarifa configurada no es válida. Contactanos para coordinar el envío.');
      }
      setQuote(nuevaCotizacion);
      onSelect?.(nuevaCotizacion);
    } catch (err) {
      if (err.name !== 'AbortError') {
        setQuote(null);
        onSelect?.(null);
        setError(err.message || 'No se pudo calcular el costo de envío.');
      }
    } finally {
      if (quoteController.current === controlador) {
        quoteController.current = null;
        setLoading(false);
      }
    }
  };

  return (
    <section className="envio-quote-panel" aria-labelledby="envio-quote-title">
      <div className="envio-panel-heading">
        <h3 id="envio-quote-title">Costo de envío</h3>
        <p>Calculamos el precio con el código postal y mostramos el domicilio de destino.</p>
      </div>
      <div className="envio-quote-actions">
        <span>Código postal: <strong>{addressPostalCode || 'completá tu dirección'}</strong></span>
        <button type="button" onClick={calcular} disabled={disabled || loading}>
          {loading ? 'Calculando…' : 'Calcular envío'}
        </button>
      </div>
      {error && <p className="envio-inline-error" role="alert">{error}</p>}
      {quote && <fieldset className="envio-rate-options">
        <legend>Envío calculado</legend>
        <div className="envio-rate-option">
          <span>
            <strong>{quote.productName}</strong>
            <small className="envio-destination-summary"><b>Destino:</b> {quote.destinationSummary}</small>
            <small className="envio-rate-zone"><b>Tarifa aplicada:</b> {quote.zone || `Código postal ${quote.postalCodeDestination}`}</small>
          </span>
          <b>${quote.price.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</b>
        </div>
      </fieldset>}
    </section>
  );
}
