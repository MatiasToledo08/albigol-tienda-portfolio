import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import PersonalizadorEquipacion3D from './PersonalizadorEquipacion3D';

export default function ImagenAmpliable({ src, alt, className = '', imgClassName = '', loading = 'lazy', configuracion3D = null }) {
  const [abierta, setAbierta] = useState(false);
  const [zoom, setZoom] = useState(1);
  const miniaturaRef = useRef(null);
  const cerrarRef = useRef(null);

  useEffect(() => {
    if (!abierta) return undefined;
    const miniaturaAlAbrir = miniaturaRef.current;
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const cerrarConEscape = (event) => {
      if (event.key === 'Escape') setAbierta(false);
    };
    document.addEventListener('keydown', cerrarConEscape);
    window.requestAnimationFrame(() => cerrarRef.current?.focus());
    return () => {
      document.body.style.overflow = overflowAnterior;
      document.removeEventListener('keydown', cerrarConEscape);
      miniaturaAlAbrir?.focus();
    };
  }, [abierta]);

  const ajustarZoom = (cambio) => setZoom((actual) => Math.max(1, Math.min(4, Number((actual + cambio).toFixed(2)))));
  const contenidoAmpliado = abierta && createPortal(
    <div className="imagen-ampliable-overlay" onClick={(event) => { if (event.target === event.currentTarget) setAbierta(false); }}>
      <section className="imagen-ampliable-dialog" role="dialog" aria-modal="true" aria-label={`Vista ampliada: ${alt || 'imagen del producto'}`}>
        <div className="imagen-ampliable-toolbar">
          <strong>{alt || 'Vista del producto'}</strong>
          {configuracion3D ? <div className="imagen-ampliable-controls"><button ref={cerrarRef} type="button" aria-label="Cerrar vista ampliada" onClick={() => setAbierta(false)}>Cerrar</button></div> : <div className="imagen-ampliable-controls">
            <button type="button" aria-label="Alejar" title="Alejar" onClick={() => ajustarZoom(-0.25)} disabled={zoom <= 1}>−</button>
            <span aria-live="polite">{Math.round(zoom * 100)}%</span>
            <button type="button" aria-label="Acercar" title="Acercar" onClick={() => ajustarZoom(0.25)} disabled={zoom >= 4}>+</button>
            <button type="button" onClick={() => setZoom(1)} disabled={zoom === 1}>Restablecer</button>
            <button ref={cerrarRef} type="button" aria-label="Cerrar vista ampliada" onClick={() => setAbierta(false)}>Cerrar</button>
          </div>}
        </div>
        <div className={`imagen-ampliable-viewport${configuracion3D ? ' imagen-ampliable-3d-viewport' : ''}`} onWheel={configuracion3D ? undefined : (event) => { event.preventDefault(); ajustarZoom(event.deltaY < 0 ? 0.15 : -0.15); }}>
          {configuracion3D
            ? <PersonalizadorEquipacion3D configuracion={configuracion3D} mostrarEncabezado={false} mostrarInsignias={false} autoRotar={false} />
            : <img
              src={src}
              alt={alt || 'Vista ampliada del producto'}
              className="imagen-ampliable-large"
              style={{ transform: `scale(${zoom})` }}
              draggable="false"
              onDoubleClick={() => setZoom((actual) => actual === 1 ? 2 : 1)}
            />}
        </div>
        <small className="imagen-ampliable-hint">{configuracion3D ? 'Arrastrá el modelo para rotarlo y usá la rueda para acercar.' : 'Usá la rueda o los botones para acercar; podés desplazarte para recorrer la imagen.'}</small>
      </section>
    </div>,
    document.body
  );

  return <>
    <button
      ref={miniaturaRef}
      type="button"
      className={`imagen-ampliable-trigger ${className}`.trim()}
      onClick={() => { setZoom(1); setAbierta(true); }}
      aria-label={`Ampliar ${alt || 'imagen del producto'}`}
      title="Ampliar imagen"
    >
      <img src={src} alt={alt || ''} className={imgClassName} loading={loading} />
      <span className="imagen-ampliable-indicador" aria-hidden="true">⤢</span>
    </button>
    {contenidoAmpliado}
  </>;
}
