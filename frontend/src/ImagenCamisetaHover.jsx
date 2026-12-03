import React from 'react';

function ImagenCamisetaHover({ camiseta, alt, loading = 'lazy' }) {
  const imagenes = [...new Set([camiseta?.imagen, ...(Array.isArray(camiseta?.imagenes) ? camiseta.imagenes : [])].filter(Boolean))];
  const imagenPrincipal = imagenes[0] || '/logo.png';
  const imagenAlternativa = imagenes[1];

  return (
    <span className={`imagen-camiseta-hover ${imagenAlternativa ? 'tiene-alternativa' : ''}`}>
      <img className="imagen-camiseta-principal" src={imagenPrincipal} alt={alt || camiseta?.nombre || 'Producto deportivo'} loading={loading} />
      {imagenAlternativa && (
        <>
          <img className="imagen-camiseta-alternativa" src={imagenAlternativa} alt="" aria-hidden="true" loading={loading} />
          <span className="imagen-camiseta-ayuda" aria-hidden="true">Otra vista</span>
        </>
      )}
    </span>
  );
}

export default ImagenCamisetaHover;
