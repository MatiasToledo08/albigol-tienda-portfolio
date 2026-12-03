import API_URL from './config';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FaArrowLeft, FaCheck, FaShoppingBag, FaStar } from 'react-icons/fa';
import { toast } from 'react-toastify';
import ImagenCamisetaHover from './ImagenCamisetaHover';

const nombreTipo = {
  titular: 'Titular',
  suplente: 'Suplente',
  arquero: 'Arquero',
  otra: 'Edición especial',
};
const nombresCategoria = {
  'camiseta-futbol': 'Camiseta de fútbol',
  botines: 'Botines',
  medias: 'Medias de fútbol',
  pantalones: 'Pantalones',
  indumentaria: 'Indumentaria',
  accesorios: 'Accesorios',
  equipamiento: 'Equipamiento deportivo',
  otros: 'Otros artículos deportivos',
};

const precioAr = (valor) => `$${Number(valor || 0).toLocaleString('es-AR')}`;

function DetalleCamiseta() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [camiseta, setCamiseta] = useState(null);
  const [catalogo, setCatalogo] = useState([]);
  const [imagenActual, setImagenActual] = useState('');
  const [talleSeleccionado, setTalleSeleccionado] = useState('');
  const [colorSeleccionado, setColorSeleccionado] = useState('');
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [agregando, setAgregando] = useState(false);
  const [puedeValorar, setPuedeValorar] = useState(false);
  const [verificandoCompra, setVerificandoCompra] = useState(false);
  const [errorVerificacionCompra, setErrorVerificacionCompra] = useState(false);
  const [guardandoValoracion, setGuardandoValoracion] = useState(false);
  const [valoracionSeleccionada, setValoracionSeleccionada] = useState(0);
  const [valoracionGuardada, setValoracionGuardada] = useState(false);
  const usuarioAutenticado = Boolean(localStorage.getItem('usuario'));

  useEffect(() => {
    const controlador = new AbortController();
    setCargando(true);
    setErrorCarga(false);
    setCamiseta(null);
    setTalleSeleccionado('');
    setColorSeleccionado('');
    setPuedeValorar(false);
    setErrorVerificacionCompra(false);
    setValoracionSeleccionada(0);
    setValoracionGuardada(false);

    fetch(`${API_URL}/camisetas/${id}`, { signal: controlador.signal })
      .then(async (respuestaCamiseta) => {
        if (!respuestaCamiseta.ok) throw new Error('No encontramos ese producto.');
        const producto = await respuestaCamiseta.json();
        setCamiseta(producto);
        const galeria = [...new Set([producto.imagen, ...(producto.imagenes || [])].filter(Boolean))];
        setImagenActual(galeria[0] || '');
      })
      .catch((error) => {
        if (error.name !== 'AbortError') {
          console.error('Error al cargar el detalle de la camiseta:', error);
          setErrorCarga(true);
        }
      })
      .finally(() => {
        if (!controlador.signal.aborted) setCargando(false);
      });

    fetch(`${API_URL}/camisetas`, { signal: controlador.signal })
      .then((respuesta) => respuesta.ok ? respuesta.json() : [])
      .then((productos) => {
        if (!controlador.signal.aborted) setCatalogo(Array.isArray(productos) ? productos : []);
      })
      .catch((error) => {
        if (error.name !== 'AbortError') console.error('No pudimos cargar las recomendaciones:', error);
      });

    const token = localStorage.getItem('token');
    setVerificandoCompra(Boolean(token));
    if (token) {
      fetch(`${API_URL}/ordenes`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controlador.signal,
      })
        .then(async (respuesta) => {
          if (!respuesta.ok) throw new Error('No se pudo verificar el historial de compras.');
          return respuesta.json();
        })
        .then((ordenes) => {
          const comproEsteModelo = Array.isArray(ordenes) && ordenes.some((orden) =>
            (orden.paymentStatus === 'approved' || Boolean(orden.paymentId))
            && (orden.productos || []).some((producto) => String(producto.camiseta?._id || producto.camiseta) === id)
          );
          if (!controlador.signal.aborted) setPuedeValorar(comproEsteModelo);
        })
        .catch((error) => {
          if (error.name !== 'AbortError') {
            console.error('No pudimos verificar si la compra permite valorar:', error);
            setErrorVerificacionCompra(true);
          }
        })
        .finally(() => {
          if (!controlador.signal.aborted) setVerificandoCompra(false);
        });
    } else {
      setVerificandoCompra(false);
    }

    return () => controlador.abort();
  }, [id]);

  const imagenes = useMemo(() => camiseta
    ? [...new Set([camiseta.imagen, ...(camiseta.imagenes || [])].filter(Boolean))]
    : [], [camiseta]);

  const relacionadas = useMemo(() => {
    if (!camiseta) return [];
    return catalogo
      .filter((producto) => producto._id !== camiseta._id)
      .map((producto) => ({
        producto,
        relevancia: Number(Boolean(camiseta.marca) && producto.marca === camiseta.marca) * 2
          + Number(Boolean(camiseta.equipo) && producto.equipo === camiseta.equipo) * 3
          + Number((producto.categoriaProducto || 'camiseta-futbol') === (camiseta.categoriaProducto || 'camiseta-futbol')) * 3
          + Number((camiseta.categoriaProducto || 'camiseta-futbol') === 'camiseta-futbol' && producto.tipoCamiseta === camiseta.tipoCamiseta) * 2
          + Number((producto.categorias || []).some((categoria) => (camiseta.categorias || []).includes(categoria))) * 2
          + Number(Boolean(camiseta.temporada) && producto.temporada === camiseta.temporada),
      }))
      .sort((a, b) => b.relevancia - a.relevancia || (b.producto.promedioEstrellas || 0) - (a.producto.promedioEstrellas || 0))
      .slice(0, 4)
      .map(({ producto }) => producto);
  }, [catalogo, camiseta]);

  const agregarAlCarrito = async () => {
    if (!usuarioAutenticado) {
      toast.warning('Iniciá sesión para comprar este producto.');
      return;
    }
    if (coloresDisponibles.length && !colorSeleccionado) {
      toast.error('Seleccioná un color para continuar.');
      return;
    }
    if (camiseta.talles?.length && !talleSeleccionado) {
      toast.error('Seleccioná un talle o variante para continuar.');
      return;
    }

    const filaVariante = inventarioPorTalle.find((fila) => fila.talle === talleSeleccionado
      && String(fila.color || '').toLocaleLowerCase('es') === colorSeleccionado.toLocaleLowerCase('es'));

    setAgregando(true);
    try {
      const respuesta = await fetch(`${API_URL}/carrito/agregar/${camiseta._id}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({ talle: talleSeleccionado, color: colorSeleccionado, sku: filaVariante?.sku || '' }),
      });
      const resultado = await respuesta.json();
      if (!respuesta.ok) throw new Error(resultado.mensaje || 'No se pudo agregar el producto al carrito.');
      toast.success('Producto agregado al carrito.');
    } catch (error) {
      toast.error(error.message || 'No se pudo conectar con la tienda.');
    } finally {
      setAgregando(false);
    }
  };

  const valorarCamiseta = async (estrellas) => {
    if (!puedeValorar || !localStorage.getItem('token')) return;
    setGuardandoValoracion(true);
    try {
      const respuesta = await fetch(`${API_URL}/camisetas/${camiseta._id}/valorar`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({ estrellas }),
      });
      const resultado = await respuesta.json();
      if (!respuesta.ok) throw new Error(resultado.mensaje || 'No se pudo guardar la valoración.');

      setValoracionSeleccionada(estrellas);
      setValoracionGuardada(true);
      toast.success('Gracias por compartir tu opinión.');
      try {
        const actualizada = await fetch(`${API_URL}/camisetas/${camiseta._id}`);
        if (actualizada.ok) setCamiseta(await actualizada.json());
      } catch {
        // La valoración ya se guardó; una falla al refrescar no debe presentarse como error de envío.
      }
    } catch (error) {
      toast.error(error.message || 'No se pudo guardar la valoración.');
    } finally {
      setGuardandoValoracion(false);
    }
  };

  if (cargando) return <div className="product-detail-state" role="status">Cargando producto…</div>;
  if (errorCarga || !camiseta) {
    return (
      <div className="product-detail-state" role="alert">
        <h2>No pudimos cargar este producto</h2>
        <p>Volvé al catálogo e intentá de nuevo.</p>
        <button type="button" className="product-back-button" onClick={() => navigate('/')}><FaArrowLeft /> Volver al inicio</button>
      </div>
    );
  }

  const tallesDisponibles = camiseta.talles || [];
  const inventarioPorTalle = Array.isArray(camiseta.stockPorTalle) ? camiseta.stockPorTalle : [];
  const coloresDisponibles = [...new Map([
    ...(camiseta.colores || []),
    ...inventarioPorTalle.map((fila) => fila.color).filter(Boolean),
  ].map((color) => [String(color).trim().toLocaleLowerCase('es'), String(color).trim()])).values()];
  const filaVarianteSeleccionada = inventarioPorTalle.find((fila) => fila.talle === talleSeleccionado
    && String(fila.color || '').toLocaleLowerCase('es') === colorSeleccionado.toLocaleLowerCase('es'));
  const stockTalleSeleccionado = inventarioPorTalle.length
    ? Number(filaVarianteSeleccionada?.stock || 0)
    : Number(camiseta.stock || 0);
  const categoriaProducto = camiseta.categoriaProducto || 'camiseta-futbol';
  const esCamiseta = categoriaProducto === 'camiseta-futbol';
  const nombreCategoria = nombresCategoria[categoriaProducto]
    || categoriaProducto.charAt(0).toLocaleUpperCase('es') + categoriaProducto.slice(1).replace(/-/g, ' ');
  const nombreModelo = camiseta.nombre || nombreCategoria;
  const calificacion = Number(camiseta.promedioEstrellas || 0);

  return (
    <div className="product-detail-page">
      <button type="button" className="product-back-link" onClick={() => navigate(-1)}><FaArrowLeft aria-hidden="true" /> Volver</button>

      <section className="product-detail-layout">
        <div className="product-gallery">
          <div className="product-main-image">
            {imagenActual
              ? <img key={imagenActual} src={imagenActual} alt={`${nombreModelo}${camiseta.marca ? ` · ${camiseta.marca}` : ''}${camiseta.equipo ? ` · ${camiseta.equipo}` : ''}`} />
              : <div className="product-no-image">Imagen no disponible</div>}
          </div>
          {imagenes.length > 1 && (
            <div className="product-thumbnails" aria-label="Fotos del producto">
              {imagenes.map((imagen, indice) => (
                <button
                  type="button"
                  key={imagen}
                  className={`product-thumbnail ${imagenActual === imagen ? 'activa' : ''}`}
                  onClick={() => setImagenActual(imagen)}
                  aria-label={`Ver foto ${indice + 1}`}
                  aria-pressed={imagenActual === imagen}
                >
                  <img src={imagen} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="product-detail-info">
          <div className="product-detail-badges">
            <span className="product-detail-type">{esCamiseta ? (nombreTipo[camiseta.tipoCamiseta] || camiseta.tipoCamiseta || 'Camiseta') : nombreCategoria}</span>
            {camiseta.novedad && <span className="product-detail-type product-detail-new">Novedad</span>}
            {(Array.isArray(camiseta.categorias) ? camiseta.categorias : []).map((categoria) => (
              <span className="product-detail-type" key={categoria}>{categoria === 'manga-larga' ? 'Manga larga' : categoria === 'edicion-especial' ? 'Edición especial' : categoria === 'retro' ? 'Retro' : categoria}</span>
            ))}
            {camiseta.temporada && <span className="product-detail-type">Temporada {camiseta.temporada}</span>}
            <span className={`stock-badge ${camiseta.stock > 0 ? 'disponible' : 'agotado'}`}>
              {camiseta.stock > 0 ? `${camiseta.stock} disponibles` : 'Sin stock'}
            </span>
          </div>
          {(camiseta.marca || camiseta.equipo) && <p className="product-detail-team">{[camiseta.marca, camiseta.equipo].filter(Boolean).join(' · ')}</p>}
          <h1>{nombreModelo}</h1>
          <div className="product-detail-rating" aria-label={`${calificacion.toFixed(1)} de 5 estrellas`}>
            <span className="product-rating-stars" aria-hidden="true">
              {[1, 2, 3, 4, 5].map((estrella) => <FaStar key={estrella} className={estrella <= Math.round(calificacion) ? 'activa' : ''} />)}
            </span>
            <span>{calificacion.toFixed(1)} · {camiseta.cantidadValoraciones || camiseta.valoraciones?.length || 0} valoraciones</span>
          </div>
          <section className="product-review-box" aria-label="Valoraciones de compradores">
            <strong>¿Compraste este producto?</strong>
            {verificandoCompra ? (
              <p>Comprobando tu historial de compras…</p>
            ) : errorVerificacionCompra ? (
              <p>No pudimos comprobar la compra ahora. Recargá el detalle para volver a intentarlo.</p>
            ) : puedeValorar ? (
              <>
                <div className="product-review-stars" role="group" aria-label={`Valorar ${nombreModelo}`}>
                  {[1, 2, 3, 4, 5].map((estrellas) => (
                    <button
                      type="button"
                      key={estrellas}
                      className={estrellas <= valoracionSeleccionada ? 'seleccionada' : ''}
                      aria-label={`${estrellas} ${estrellas === 1 ? 'estrella' : 'estrellas'}`}
                      aria-pressed={valoracionSeleccionada === estrellas}
                      disabled={guardandoValoracion}
                      onClick={() => valorarCamiseta(estrellas)}
                    ><FaStar aria-hidden="true" /></button>
                  ))}
                </div>
                <p>{valoracionGuardada ? 'Tu valoración ya está registrada. Podés actualizarla cuando quieras.' : 'Tu experiencia ayuda a otros hinchas a elegir.'}</p>
              </>
            ) : usuarioAutenticado ? (
              <p>La valoración se habilita después de comprar este modelo.</p>
            ) : (
              <p><Link to="/login">Iniciá sesión</Link> y, después de comprar, vas a poder dejar tu opinión.</p>
            )}
          </section>
          <p className="product-detail-price">{precioAr(camiseta.precio)}</p>

          <div className="product-detail-description">
            <h2>Detalles del producto</h2>
            <p>{camiseta.descripcion || `${nombreModelo}${camiseta.equipo ? ` de ${camiseta.equipo}` : ''}. Consultá las opciones disponibles y sumalo a tu carrito.`}</p>
            <dl>
              <div><dt>Categoría</dt><dd>{nombreCategoria}</dd></div>
              {camiseta.marca && <div><dt>Marca</dt><dd>{camiseta.marca}</dd></div>}
              {camiseta.equipo && <div><dt>Equipo</dt><dd>{camiseta.equipo}</dd></div>}
              {esCamiseta && <div><dt>Modelo</dt><dd>{nombreTipo[camiseta.tipoCamiseta] || camiseta.tipoCamiseta || 'Edición especial'}</dd></div>}
              {camiseta.temporada && <div><dt>Temporada</dt><dd>{camiseta.temporada}</dd></div>}
              <div><dt>Disponibilidad</dt><dd>{camiseta.stock > 0 ? `${camiseta.stock} unidades` : 'Sin stock'}</dd></div>
            </dl>
          </div>

          {coloresDisponibles.length > 0 && <div className="product-color-selector">
            <label className="product-size-heading" htmlFor="product-color"><span>Color</span><span>{coloresDisponibles.length} opciones</span></label>
            <select id="product-color" value={colorSeleccionado} onChange={(event) => {
              setColorSeleccionado(event.target.value);
              setTalleSeleccionado('');
            }}>
              <option value="">Elegí un color</option>
              {coloresDisponibles.map((color) => <option key={color} value={color}>{color}</option>)}
            </select>
          </div>}

          {tallesDisponibles.length > 0 && <div className="product-size-selector">
            <div className="product-size-heading"><span>Talles o variantes</span><span>{tallesDisponibles.length} opciones</span></div>
            <div className="product-size-options">
              {tallesDisponibles.map((talle) => {
                const filaStock = inventarioPorTalle.find((fila) => fila.talle === talle
                  && String(fila.color || '').toLocaleLowerCase('es') === colorSeleccionado.toLocaleLowerCase('es'));
                const disponible = inventarioPorTalle.length
                  ? Number(filaStock?.stock || 0)
                  : Number(camiseta.stock || 0);
                return (
                <button
                  type="button"
                  key={talle}
                  className={talleSeleccionado === talle ? 'seleccionado' : ''}
                  onClick={() => setTalleSeleccionado(talle)}
                  disabled={(coloresDisponibles.length > 0 && !colorSeleccionado) || disponible < 1}
                  aria-pressed={talleSeleccionado === talle}
                >
                  {talle}{inventarioPorTalle.length > 0 && <small> · {disponible}</small>}{talleSeleccionado === talle && <FaCheck aria-hidden="true" />}
                </button>
                );
              })}
            </div>
          </div>}

          {usuarioAutenticado ? (
            <button type="button" className="product-add-button" onClick={agregarAlCarrito} disabled={!camiseta.stock || (coloresDisponibles.length > 0 && !colorSeleccionado) || (tallesDisponibles.length > 0 && !talleSeleccionado) || (inventarioPorTalle.length > 0 && (tallesDisponibles.length === 0 || Boolean(talleSeleccionado)) && stockTalleSeleccionado < 1) || agregando}>
              <FaShoppingBag aria-hidden="true" />
              {agregando ? 'Agregando…' : camiseta.stock > 0 ? (tallesDisponibles.length && talleSeleccionado && stockTalleSeleccionado < 1 ? 'Variante sin stock' : 'Agregar al carrito') : 'Sin stock'}
            </button>
          ) : (
            <Link to="/login" className="product-add-button"><FaShoppingBag aria-hidden="true" /> Iniciá sesión para comprar</Link>
          )}
          <p className="product-detail-purchase-note">Compra protegida · Atención personalizada</p>
          {tallesDisponibles.length > 0 && <details className="product-purchase-details">
            <summary>Guía de talles</summary>
            <p>{esCamiseta ? 'Compará con una camiseta que te quede cómoda: medí el ancho de axila a axila y el largo desde el hombro hasta el ruedo.' : 'Si necesitás medidas exactas de esta variante, consultanos antes de comprar.'} Si necesitás confirmar medidas o disponibilidad, escribinos antes de comprar.</p>
          </details>}
          <details className="product-purchase-details">
            <summary>Envíos, cambios y pagos</summary>
            <p>El sitio no calcula costos ni plazos de envío. Consultá las opciones de entrega y las condiciones de cambio antes de completar el pago.</p>
            <p>El pago del pedido se realiza mediante Mercado Pago.</p>
            <a href={`https://wa.me/5492645184793?text=${encodeURIComponent(`Hola, quiero consultar por ${nombreModelo}${camiseta.equipo ? ` de ${camiseta.equipo}` : ''}: envíos y cambios.`)}`} target="_blank" rel="noreferrer">Consultar por WhatsApp</a>
          </details>
        </div>
      </section>

      {relacionadas.length > 0 && (
        <section className="related-products">
          <div className="related-products-heading">
            <div><span className="section-eyebrow">PARA SEGUIR EXPLORANDO</span><h2>También te puede gustar</h2></div>
            <Link to="/">Ver toda la colección</Link>
          </div>
          <div className="related-products-grid">
            {relacionadas.map((producto) => (
              <Link
                className="related-product-card"
                to={`/camiseta/${producto._id}`}
                key={producto._id}
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              >
                <div className="related-product-image"><ImagenCamisetaHover camiseta={producto} alt={producto.nombre} /></div>
                <span className="related-product-team">{[producto.marca, producto.equipo].filter(Boolean).join(' · ')}</span>
                <strong>{producto.nombre}</strong>
                <span className="related-product-price">{precioAr(producto.precio)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default DetalleCamiseta;
