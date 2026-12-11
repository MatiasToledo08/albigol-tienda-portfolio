import API_URL from './config';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useLocation, useNavigate } from 'react-router-dom';
import { FaSearch, FaShoppingCart, FaStar, FaTrashAlt, FaInstagram, FaFacebookF, FaYoutube, FaTwitter } from 'react-icons/fa';
import './App.css';
import Carrito from './Carrito';
import CamisetaForm from './CamisetaForm';
import Historial from './Historial';
import AdminPanel from './AdminPanel';
import DetalleCamiseta from './DetalleCamiseta';
import { cssTransition, ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './StorefrontTheme.css';
import './Responsive.css';
import Contacto from './Contacto';
import Perfil from "./Perfil";
import ForgotPassword from "./ForgotPassword";
import ResetPassword from "./ResetPassword";
import WhatsAppButton from "./WhatsAppButton";
import AdminCupones from "./AdminCupones";
import Login from "./Login";
import Registro from "./Registro";
import PersonalizadorCamiseta from './PersonalizadorCamiseta';
import ChatbotWidget from './ChatbotWidget';
import ImagenCamisetaHover from './ImagenCamisetaHover';
import PagoExitoso from './PagoExitoso'; // Asegurate de que esta sea la ruta correcta a tu componente
import { confirmarConToast, consumirToastCompra } from './notificaciones';

const formatoPrecio = (precio) => `$${Number(precio || 0).toLocaleString('es-AR')}`;
const coloresProducto = (producto) => [...new Map([
  ...(producto?.colores || []),
  ...(producto?.stockPorTalle || []).map((fila) => fila.color).filter(Boolean),
].map((color) => [String(color).trim().toLocaleLowerCase('es'), String(color).trim()])).values()];
const stockDeVariante = (producto, talle = '', color = '') => {
  const filas = producto?.stockPorTalle || [];
  if (!filas.length) return Number(producto?.stock || 0);
  return Number(filas.find((fila) => String(fila.talle || '') === String(talle || '')
    && String(fila.color || '').toLocaleLowerCase('es') === String(color || '').toLocaleLowerCase('es'))?.stock || 0);
};
const ETIQUETAS_CATEGORIA = {
  retro: 'Retro',
  'manga-larga': 'Manga larga',
  'edicion-especial': 'Edición especial',
};
const CATEGORIAS_PRODUCTO = [
  { id: 'camiseta-futbol', nombre: 'Camisetas' },
  { id: 'botines', nombre: 'Botines' },
  { id: 'medias', nombre: 'Medias de fútbol' },
  { id: 'pantalones', nombre: 'Pantalones' },
  { id: 'indumentaria', nombre: 'Indumentaria' },
  { id: 'accesorios', nombre: 'Accesorios' },
  { id: 'equipamiento', nombre: 'Equipamiento' },
  { id: 'otros', nombre: 'Otros deportivos' },
];
const COLECCIONES = [
  { id: 'todas', nombre: 'Todas' },
  { id: 'novedad', nombre: 'Novedades' },
  { id: 'retro', nombre: 'Retro' },
  { id: 'manga-larga', nombre: 'Manga larga' },
  { id: 'edicion-especial', nombre: 'Ediciones especiales' },
  { id: 'temporada', nombre: 'Por temporada' },
];
const ETIQUETAS_COLECCION_BASE = ['retro', 'manga-larga', 'edicion-especial'];
const REDES_SOCIALES = [
  { nombre: 'Instagram', url: process.env.REACT_APP_INSTAGRAM_URL || 'https://www.instagram.com/', Icono: FaInstagram },
  { nombre: 'Facebook', url: process.env.REACT_APP_FACEBOOK_URL || 'https://www.facebook.com/', Icono: FaFacebookF },
  { nombre: 'YouTube', url: process.env.REACT_APP_YOUTUBE_URL || 'https://www.youtube.com/', Icono: FaYoutube },
  { nombre: 'X / Twitter', url: process.env.REACT_APP_X_URL || 'https://x.com/', Icono: FaTwitter },
];
const REFERENTES_FUTBOL = [
  {
    id: 'messi-2010',
    nombre: 'Lionel Messi',
    equipo: 'Selección Argentina',
    imagen: '/images/footballers/messi.jpg',
    archivo: 'https://commons.wikimedia.org/wiki/File:Lionel_Messi_2010.jpg',
    autor: 'Saadick Dhansay',
    licencia: 'CC BY 2.0',
    licenciaUrl: 'https://creativecommons.org/licenses/by/2.0/',
    descripcion: 'El capitán argentino que llevó a la Selección a lo más alto.',
    video: { id: '3ZRJUtQMvDU', titulo: 'Sus 35 mejores goles con Argentina · TyC Sports' },
  },
  {
    id: 'passarella-1986',
    nombre: 'Daniel Passarella',
    equipo: 'Selección Argentina',
    imagen: '/images/footballers/passarella.jpg',
    descripcion: 'Un defensor icónico de la Selección Argentina.',
    video: { id: 'T3-QejVvKnQ', titulo: 'Sus mejores goles · TyC Sports' },
    },
    {
    id: 'kempes-1978',
    nombre: 'Mario Kempes',
    equipo: 'Selección Argentina',
    imagen: '/images/footballers/images (2).jpg',
    descripcion: 'El goleador que brilló en la Copa del Mundo de 1978.',
    video: { id: 'C7PMSNABUn4', titulo: 'Todos sus goles en 1978 · FIFA' },
    },
    {
    id: 'riquelme-2006',
    nombre: 'Juan Román Riquelme',
    equipo: 'Selección Argentina',
    imagen: '/images/footballers/riquelme.jpg',
    descripcion: 'Un talentoso mediocampista que dejó su huella en la historia del fútbol argentino.',
    video: { id: 'eP-JTo-1qlI', titulo: 'Mejores jugadas en la Libertadores · CONMEBOL' },
    },
    {
    id: 'batistuta-1998',
    nombre: 'Gabriel Batistuta',
    equipo: 'Selección Argentina',
    imagen: '/images/footballers/batistuta.jpg',
    descripcion: 'El goleador más prolífico de la historia de la Selección Argentina.',
    video: { id: 'aui-9pFaUdQ', titulo: 'Sus mejores goles con Argentina · TyC Sports' },
    },
  {
    id: 'maradona-1986',
    nombre: 'Diego Maradona',
    equipo: 'Una leyenda argentina',
    imagen: '/images/footballers/maradona.jpg',
    archivo: 'https://commons.wikimedia.org/wiki/File:Diego_Maradona.jpg',
    autor: 'Armando Tovar',
    licencia: 'CC BY-SA 3.0',
    licenciaUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    descripcion: 'Un símbolo eterno de la historia del fútbol argentino.',
    video: { id: 'XegYZ8y3xMY', titulo: 'Sus cinco mejores goles mundialistas · FIFA' },
  },
  {
    id: 'di-maria-2022',
    nombre: 'Ángel Di María',
    equipo: 'Selección Argentina',
    imagen: '/images/footballers/di-maria.jpg',
    archivo: 'https://commons.wikimedia.org/wiki/File:Angel_di_Maria-Portugal_vs._Argentina.jpg',
    autor: 'Fanny Schertzer',
    licencia: 'CC BY 3.0',
    licenciaUrl: 'https://creativecommons.org/licenses/by/3.0/',
    descripcion: 'Un campeón decisivo que dejó su marca en la Selección.',
    video: { id: '_OfAFkjEG5o', titulo: 'Sus mejores momentos con Argentina · TyC Sports' },
  },
  {
    id: 'emiliano-martinez-2022',
    nombre: 'Emiliano Martínez',
    equipo: 'Selección Argentina',
    imagen: '/images/footballers/dibu.martinez.jpg',
    archivo: 'https://commons.wikimedia.org/wiki/File:Emiliano_Martinez.jpg',
    autor: 'Kenny Rowland',
    licencia: 'CC BY-SA 4.0',
    licenciaUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    descripcion: 'El arquero campeón que se convirtió en protagonista de noches inolvidables.',
    video: { id: 'dK-m64roJpU', titulo: 'Atajadas destacadas · FIFA' },
  },
];

function useScrollOpacity(elementRef, active = true) {
  const [opacity, setOpacity] = useState(0);

  useEffect(() => {
    if (!active) {
      setOpacity(1);
      return undefined;
    }

    const element = elementRef.current;
    if (!element || typeof IntersectionObserver === 'undefined') {
      setOpacity(1);
      return undefined;
    }

    const observer = new IntersectionObserver(([entry]) => {
      setOpacity(entry.isIntersecting ? entry.intersectionRatio : 0);
    }, { threshold: Array.from({ length: 21 }, (_, index) => index / 20) });

    observer.observe(element);
    return () => observer.disconnect();
  }, [active, elementRef]);

  return opacity;
}

const CLAVE_FOTO_HERO = 'albigol-ultima-foto-hero';
const CLAVE_FOTOS_GALERIA = 'albigol-ultimas-fotos-galeria-v2';

function leerSesion(clave) {
  try {
    return window.sessionStorage.getItem(clave);
  } catch {
    return null;
  }
}

function guardarSesion(clave, valor) {
  try {
    window.sessionStorage.setItem(clave, valor);
  } catch {
    // La rotación sigue funcionando aunque el navegador bloquee sessionStorage.
  }
}

function elegirFotoHero() {
  const anterior = leerSesion(CLAVE_FOTO_HERO);
  const candidatas = REFERENTES_FUTBOL.filter((referente) => referente.id !== anterior);
  const elegida = candidatas[Math.floor(Math.random() * candidatas.length)] || REFERENTES_FUTBOL[0];
  guardarSesion(CLAVE_FOTO_HERO, elegida.id);
  return elegida;
}

function elegirFotosGaleria() {
  const elegidas = [...REFERENTES_FUTBOL];
  for (let i = elegidas.length - 1; i > 0; i -= 1) {
    const indiceAleatorio = Math.floor(Math.random() * (i + 1));
    [elegidas[i], elegidas[indiceAleatorio]] = [elegidas[indiceAleatorio], elegidas[i]];
  }

  const anterior = leerSesion(CLAVE_FOTOS_GALERIA);
  if (elegidas.map(({ id }) => id).join(',') === anterior) elegidas.push(elegidas.shift());
  return elegidas;
}
const TransicionToastAlbigol = cssTransition({
  enter: 'albigol-toast-enter',
  exit: 'albigol-toast-exit',
  appendPosition: false,
  collapse: true,
  collapseDuration: 300,
});

function BannerBienvenida() {
  const location = useLocation();
  const rutaAnterior = React.useRef(location.pathname);
  const heroRef = useRef(null);
  const [foto, setFoto] = useState(null);

  useEffect(() => {
    if (location.pathname === '/' && (rutaAnterior.current !== '/' || !foto)) {
      setFoto(elegirFotoHero());
    }
    rutaAnterior.current = location.pathname;
  }, [location.pathname, foto]);

  useEffect(() => {
    const hero = heroRef.current;
    if (location.pathname !== '/' || !hero) return undefined;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      hero.style.opacity = '1';
      return undefined;
    }

    let frame = 0;
    const updateOpacity = () => {
      frame = 0;
      const { top, height } = hero.getBoundingClientRect();
      const recorrido = Math.max(height, 1);
      const progreso = Math.min(Math.max(-top / recorrido, 0), 1);
      hero.style.opacity = String(1 - progreso);
    };
    const scheduleOpacityUpdate = () => {
      if (!frame) frame = window.requestAnimationFrame(updateOpacity);
    };

    updateOpacity();
    window.addEventListener('scroll', scheduleOpacityUpdate, { passive: true });
    window.addEventListener('resize', scheduleOpacityUpdate);

    return () => {
      window.removeEventListener('scroll', scheduleOpacityUpdate);
      window.removeEventListener('resize', scheduleOpacityUpdate);
      if (frame) window.cancelAnimationFrame(frame);
      hero.style.opacity = '';
    };
  }, [location.pathname]);

  if (location.pathname !== '/') return null;

  return (
    <section className="banner-bienvenida">
      <div ref={heroRef} className="hero-player" data-jugador={foto?.id}>
        {foto && <img key={foto.id} src={foto.imagen} alt={`${foto.nombre} durante un partido`} loading="eager" decoding="async" />}
      </div>
      <div className="banner-contenido">
        <span className="hero-eyebrow">ALBIGOL · EQUIPATE PARA JUGAR</span>
        <h1>Todo para vivir el deporte.</h1>
        <p>Camisetas, botines y artículos deportivos para alentar y salir a la cancha.</p>
        <a className="hero-cta" href="#catalogo">Explorar productos <span aria-hidden="true">↓</span></a>
      </div>
      <div className="hero-decoration" aria-hidden="true"><span>10</span></div>
    </section>
  );
}

function GaleriaReferentes() {
  const [referentes] = useState(elegirFotosGaleria);

  useEffect(() => {
    guardarSesion(CLAVE_FOTOS_GALERIA, referentes.map(({ id }) => id).join(','));
  }, [referentes]);

  return (
    <section className="football-legends" aria-labelledby="football-legends-title">
      <div className="football-legends-heading">
        <span className="section-eyebrow">HISTORIAS QUE INSPIRAN</span>
        <h2 id="football-legends-title">Ídolos del fútbol argentino</h2>
        <p>Un homenaje editorial a quienes hicieron historia con la camiseta.</p>
      </div>
      <div className="football-legends-grid">
          {referentes.map((referente) => (
          <article className="football-legend-card" data-jugador={referente.id} key={referente.id}>
            <ImagenReferenteConFade referente={referente} />
            <div className="football-legend-copy">
              <span>{referente.equipo}</span>
              <h3>{referente.nombre}</h3>
              <p>{referente.descripcion}</p>
            </div>
          </article>
        ))}
      </div>
      <div className="football-legends-videos" aria-labelledby="football-legends-videos-title">
        <div className="football-legends-videos-heading">
          <span className="section-eyebrow">MOMENTOS INOLVIDABLES</span>
          <h3 id="football-legends-videos-title">Sus mejores jugadas</h3>
          <p>Seleccioná una miniatura para ver cada jugada en YouTube.</p>
        </div>
        <div className="football-legends-video-grid">
          {referentes.map((referente) => (
            <article className="football-legend-video" key={`${referente.id}-video`}>
              <div className="football-legend-video-frame">
                <a
                  className="football-legend-video-preview"
                  href={`https://www.youtube.com/watch?v=${referente.video.id}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Ver en YouTube: ${referente.nombre}, ${referente.video.titulo}`}
                >
                  <img
                    src={`https://i.ytimg.com/vi/${referente.video.id}/hqdefault.jpg`}
                    alt=""
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="football-legend-video-play" aria-hidden="true">▶</span>
                </a>
              </div>
              <div className="football-legend-video-copy">
                <strong>{referente.nombre}</strong>
                <span>{referente.video.titulo}</span>
                <a href={`https://www.youtube.com/watch?v=${referente.video.id}`} target="_blank" rel="noreferrer">
                  Ver en YouTube <span aria-hidden="true">↗</span>
                </a>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function ImagenReferenteConFade({ referente }) {
  const fotoRef = useRef(null);
  const opacidad = useScrollOpacity(fotoRef);

  return (
    <div ref={fotoRef} className="football-legend-photo" style={{ opacity: opacidad }}>
      <img key={referente.id} src={referente.imagen} alt={`Fotografía de ${referente.nombre}`} loading="lazy" />
    </div>
  );
}

function ToastCompraEnInicio() {
  const location = useLocation();

  useEffect(() => {
    if (location.pathname !== '/') return;
    const notificacion = consumirToastCompra();
    if (!notificacion) return;

    if (notificacion.tipo === 'warning') toast.warning(notificacion.mensaje);
    else toast.success(notificacion.mensaje);
  }, [location.pathname]);

  return null;
}

function NotificacionesEnVivo({ usuario, token }) {
  const consultaActiva = useRef(false);

  useEffect(() => {
    if (!usuario || !token) return undefined;
    let activo = true;

    const consultar = async () => {
      if (consultaActiva.current) return;
      consultaActiva.current = true;
      try {
        const respuesta = await fetch(`${API_URL}/notificaciones/no-leidas`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!respuesta.ok) return;
        const notificaciones = await respuesta.json();
        if (!activo || !notificaciones.length) return;
        if (notificaciones.some(({ tipo }) => tipo === 'nueva-compra')) window.dispatchEvent(new Event('ordenesAdminActualizadas'));
        if (notificaciones.some(({ tipo }) => tipo === 'estado-pedido')) window.dispatchEvent(new Event('historialPedidosActualizado'));
        if (notificaciones.some(({ tipo }) => tipo === 'estado-postventa')) {
          window.dispatchEvent(new Event('historialPostventaActualizado'));
          window.dispatchEvent(new Event('historialPedidosActualizado'));
        }
        const reciente = notificaciones[0];
        const mensaje = notificaciones.length === 1
          ? `${reciente.titulo}: ${reciente.mensaje}`
          : `Tenés ${notificaciones.length} avisos nuevos. ${reciente.titulo}: ${reciente.mensaje}`;
        toast.info(mensaje, { autoClose: 8500 });
        await fetch(`${API_URL}/notificaciones/leer`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ ids: notificaciones.map(({ _id }) => _id) }),
        });
      } catch (error) {
        console.error('No se pudieron consultar las notificaciones:', error);
      } finally {
        consultaActiva.current = false;
      }
    };

    void consultar();
    const intervalo = window.setInterval(consultar, 20000);
    return () => {
      activo = false;
      window.clearInterval(intervalo);
    };
  }, [usuario?.id, usuario?._id, token]);

  return null;
}

function PublicidadDestacada({ productos, esAdmin }) {
  const location = useLocation();
  const [abierta, setAbierta] = useState(false);
  const producto = useMemo(() => {
    const disponibles = (productos || []).filter((item) => {
      const variantes = Array.isArray(item.stockPorTalle) ? item.stockPorTalle : [];
      return variantes.length
        ? variantes.some((variante) => Number(variante.stock || 0) > 0)
        : Number(item.stock || 0) > 0;
    });
    if (!disponibles.length) return null;

    let ultimoProductoId = '';
    try { ultimoProductoId = window.localStorage.getItem('albigol-publicidad-ultimo-producto') || ''; } catch { /* storage opcional */ }
    const alternativas = disponibles.filter((item) => String(item._id) !== ultimoProductoId);
    const candidatos = alternativas.length ? alternativas : disponibles;
    return candidatos[Math.floor(Math.random() * candidatos.length)];
  }, [productos]);

  useEffect(() => {
    if (location.pathname !== '/' || esAdmin || !producto) return undefined;
    try {
      if (sessionStorage.getItem('albigol-publicidad-vista')) return undefined;
    } catch {
      // El anuncio sigue disponible si el navegador bloquea sessionStorage.
    }
    const temporizador = window.setTimeout(() => {
      setAbierta(true);
      try { sessionStorage.setItem('albigol-publicidad-vista', '1'); } catch { /* storage opcional */ }
      try { window.localStorage.setItem('albigol-publicidad-ultimo-producto', String(producto._id)); } catch { /* storage opcional */ }
    }, 900);
    return () => window.clearTimeout(temporizador);
  }, [location.pathname, esAdmin, producto]);

  useEffect(() => {
    if (!abierta) return undefined;
    const cerrarConEscape = (event) => {
      if (event.key === 'Escape') setAbierta(false);
    };
    window.addEventListener('keydown', cerrarConEscape);
    return () => window.removeEventListener('keydown', cerrarConEscape);
  }, [abierta]);

  if (!abierta || !producto) return null;
  const etiqueta = producto.novedad ? 'NOVEDAD' : Number(producto.promedioEstrellas || 0) > 0 ? 'DESTACADO' : 'RECOMENDADO';
  const categoria = CATEGORIAS_PRODUCTO.find((opcion) => opcion.id === (producto.categoriaProducto || 'camiseta-futbol'))?.nombre || 'Artículo deportivo';

  return (
    <div className="product-promo-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAbierta(false); }}>
      <section className="product-promo-dialog" role="dialog" aria-modal="true" aria-labelledby="product-promo-title" aria-describedby="product-promo-description">
        <button className="product-promo-close" type="button" onClick={() => setAbierta(false)} aria-label="Cerrar publicidad">×</button>
        <div className="product-promo-image-wrap">
          <img src={producto.imagen || producto.imagenes?.[0] || '/logo.png'} alt={producto.nombre} />
        </div>
        <div className="product-promo-copy">
          <span className="product-promo-eyebrow">{etiqueta} · {categoria} · ALBIGOL</span>
          <h2 id="product-promo-title">{producto.nombre}</h2>
          <p id="product-promo-description" className="product-promo-description" tabIndex={0}>{producto.descripcion || 'Descubrí este artículo deportivo disponible en nuestra tienda.'}</p>
          <strong>{formatoPrecio(producto.precio)}</strong>
          <Link className="product-promo-cta" to={`/camiseta/${producto._id}`} onClick={() => setAbierta(false)}>Ver producto <span aria-hidden="true">→</span></Link>
        </div>
      </section>
    </div>
  );
}

function AppContenido() {
  const navigate = useNavigate();
  const [favoritos, setFavoritos] = useState([]);
  const [camisetas, setCamisetas] = useState([]);
  const [opcionesCatalogo, setOpcionesCatalogo] = useState({ categoriasColeccion: ETIQUETAS_COLECCION_BASE, temporadas: [], marcas: [], equipos: [] });
  const [cargandoCatalogo, setCargandoCatalogo] = useState(true);
  const [errorCatalogo, setErrorCatalogo] = useState(false);
  const [usuario, setUsuario] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('token') || '');
  const [busqueda, setBusqueda] = useState('');
  const [orden, setOrden] = useState('');
  const [marcaFiltro, setMarcaFiltro] = useState('');
  const [equipoFiltro, setEquipoFiltro] = useState('');
  const [categoriaProductoActiva, setCategoriaProductoActiva] = useState('todas');
  const [coleccionActiva, setColeccionActiva] = useState('todas');
  const [temporadaFiltro, setTemporadaFiltro] = useState('');
  const [talleSeleccionado, setTalleSeleccionado] = useState({});
  const [colorSeleccionado, setColorSeleccionado] = useState({});
  const [mostrarFormularioCamiseta, setMostrarFormularioCamiseta] = useState(false);

  const categoriasColeccionDisponibles = [...new Map([...(opcionesCatalogo.categoriasColeccion || []), ...camisetas.flatMap((camiseta) => Array.isArray(camiseta.categorias) ? camiseta.categorias : [])].map((categoria) => [categoria.toLocaleLowerCase('es'), categoria])).values()];
  const coleccionesDisponibles = useMemo(() => [
    ...COLECCIONES,
    ...categoriasColeccionDisponibles
      .filter((categoria) => !ETIQUETAS_COLECCION_BASE.some((base) => base.toLocaleLowerCase('es') === categoria.toLocaleLowerCase('es')))
      .map((categoria) => ({ id: `categoria:${categoria}`, nombre: categoria, categoria })),
  ], [opcionesCatalogo.categoriasColeccion, camisetas]);
  const temporadasDisponibles = [...new Set([...(opcionesCatalogo.temporadas || []), ...camisetas.map((camiseta) => String(camiseta.temporada || '').trim())].filter(Boolean))]
    .sort((a, b) => b.localeCompare(a, 'es', { numeric: true }));
  const marcasDisponibles = [...new Map([
    ...camisetas.map((producto) => String(producto.marca || '').trim()),
    ...(opcionesCatalogo.marcas || []),
  ].filter(Boolean).map((marca) => [marca.toLocaleLowerCase('es'), marca])).values()]
    .sort((a, b) => a.localeCompare(b, 'es'));
  const equiposDisponibles = [...new Map([
    ...camisetas.map((producto) => String(producto.equipo || '').trim()),
    ...(opcionesCatalogo.equipos || []),
  ].filter(Boolean).map((equipo) => [equipo.toLocaleLowerCase('es'), equipo])).values()]
    .sort((a, b) => a.localeCompare(b, 'es'));
  const categoriasProductoDisponibles = [
    ...CATEGORIAS_PRODUCTO,
    ...[...new Set(camisetas.map((producto) => String(producto.categoriaProducto || 'camiseta-futbol').trim()).filter(Boolean))]
      .filter((categoria) => !CATEGORIAS_PRODUCTO.some((opcion) => opcion.id === categoria))
      .sort((a, b) => a.localeCompare(b, 'es'))
      .map((id) => ({ id, nombre: id.charAt(0).toLocaleUpperCase('es') + id.slice(1).replace(/-/g, ' ') })),
  ];
  const camisetasVisibles = useMemo(() => {
    const consulta = busqueda.trim().toLocaleLowerCase('es');
    return camisetas
      .filter((camiseta) => {
        const nombre = String(camiseta.nombre || '').toLocaleLowerCase('es');
        const marca = String(camiseta.marca || '').toLocaleLowerCase('es');
        const equipo = String(camiseta.equipo || '').toLocaleLowerCase('es');
        const categoriaProducto = camiseta.categoriaProducto || 'camiseta-futbol';
        const categoriaProductoTexto = String(categoriaProducto).toLocaleLowerCase('es');
        const categorias = Array.isArray(camiseta.categorias) ? camiseta.categorias : [];
        const categoriaColeccionActiva = coleccionesDisponibles.find((coleccion) => coleccion.id === coleccionActiva)?.categoria || coleccionActiva;
        const cumpleColeccion = coleccionActiva === 'todas'
          || (coleccionActiva === 'novedad' && Boolean(camiseta.novedad))
          || (coleccionActiva === 'temporada' && Boolean(camiseta.temporada)
            && (!temporadaFiltro || camiseta.temporada === temporadaFiltro))
          || (coleccionActiva !== 'novedad' && coleccionActiva !== 'temporada' && categorias.includes(categoriaColeccionActiva));
        return (!consulta || nombre.includes(consulta) || marca.includes(consulta) || equipo.includes(consulta) || categoriaProductoTexto.includes(consulta))
          && (categoriaProductoActiva === 'todas' || categoriaProducto === categoriaProductoActiva)
          && (!marcaFiltro || camiseta.marca === marcaFiltro)
          && (!equipoFiltro || camiseta.equipo === equipoFiltro)
          && cumpleColeccion;
      })
      .sort((a, b) => {
        if (orden === 'precio_asc') return Number(a.precio || 0) - Number(b.precio || 0);
        if (orden === 'precio_desc') return Number(b.precio || 0) - Number(a.precio || 0);
        if (orden === 'estrellas') return (b.promedioEstrellas || 0) - (a.promedioEstrellas || 0);
        if (orden === 'novedades') return Number(Boolean(b.novedad)) - Number(Boolean(a.novedad));
        return 0;
      });
  }, [busqueda, camisetas, categoriaProductoActiva, coleccionActiva, coleccionesDisponibles, equipoFiltro, marcaFiltro, orden, temporadaFiltro]);

  const cambiarColeccion = (coleccion) => {
    setColeccionActiva(coleccion);
    if (coleccion !== 'temporada') setTemporadaFiltro('');
  };

  const tituloColeccion = coleccionesDisponibles.find((coleccion) => coleccion.id === coleccionActiva)?.nombre || 'La colección';

  useEffect(() => {
    const u = localStorage.getItem("usuario");
    if (u) {
      try {
        setUsuario(JSON.parse(u));
      } catch {
        localStorage.removeItem('usuario');
      }
    }
  }, []);

  useEffect(() => {
    cargarCamisetas();
    cargarFavoritos();

    fetch(`${API_URL}/catalogo/opciones`)
      .then((respuesta) => respuesta.ok ? respuesta.json() : null)
      .then((opciones) => {
        if (opciones) setOpcionesCatalogo((actuales) => ({
          categoriasColeccion: [...new Set([...(opciones.categoriasColeccion || actuales.categoriasColeccion || ETIQUETAS_COLECCION_BASE)])],
          temporadas: [...new Set(opciones.temporadas || actuales.temporadas || [])],
          marcas: [...new Set(opciones.marcas || actuales.marcas || [])],
          equipos: [...new Set(opciones.equipos || actuales.equipos || [])],
        }));
      })
      .catch((error) => console.error('No se pudieron cargar las opciones de colección:', error));

    const handleStockUpdate = () => cargarCamisetas();
    window.addEventListener('stockActualizado', handleStockUpdate);
    return () => window.removeEventListener('stockActualizado', handleStockUpdate);
  }, []);

  useEffect(() => {
    if (token) cargarFavoritos();
  }, [token]);

  const cargarCamisetas = async () => {
    try {
      const res = await fetch(`${API_URL}/camisetas`);
      if (!res.ok) throw new Error('No se pudo cargar el catálogo');
      const data = await res.json();
      setCamisetas(Array.isArray(data) ? data : []);
      setErrorCatalogo(false);
    } catch (error) {
      console.error('Error al cargar camisetas:', error);
      setErrorCatalogo(true);
    } finally {
      setCargandoCatalogo(false);
    }
  };

  const agregarCamisetaAdmin = async (datos) => {
    try {
      const res = await fetch(`${API_URL}/camisetas`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: datos,
      });

      const nueva = await res.json();
      if (!res.ok) {
        toast.error(nueva.mensaje || nueva.error || 'No se pudo publicar el producto.');
        return false;
      }
      setCamisetas(prev => [...prev, nueva]);
      toast.success("Producto agregado exitosamente");
      return true;
    } catch (error) {
      console.error('Error al agregar producto:', error);
      toast.error('No se pudo publicar el producto. Revisá tu conexión e intentá nuevamente.');
      return false;
    }
  };

  const publicarCamisetaAdmin = async (datos) => {
    const publicada = await agregarCamisetaAdmin(datos);
    if (publicada) setMostrarFormularioCamiseta(false);
    return publicada;
  };

  const cerrarSesion = () => {
    setUsuario(null);
    setToken('');
    setFavoritos([]);
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');
    navigate('/', { replace: true });
    toast.info("Sesión cerrada");
  };

  const agregarAlCarrito = async (id) => {
    const talle = talleSeleccionado[id];
    const producto = camisetas.find((item) => item._id === id);
    const colores = coloresProducto(producto);
    const color = colorSeleccionado[id] || '';
    if (producto?.talles?.length && !talle) {
      toast.error('Seleccioná un talle o variante para continuar.');
      return;
    }
    if (colores.length && !color) {
      toast.error('Seleccioná un color para continuar.');
      return;
    }
    const filaVariante = producto?.stockPorTalle?.find((fila) => String(fila.talle || '') === String(talle || '')
      && String(fila.color || '').toLocaleLowerCase('es') === color.toLocaleLowerCase('es'));

    try {
      const res = await fetch(`${API_URL}/carrito/agregar/${id}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ talle: talle || '', color, sku: filaVariante?.sku || '' })
      });

      const data = await res.json();

      if (res.ok) {
        toast.success('Producto agregado al carrito.');
      } else {
        toast.error(data.mensaje || 'No se pudo agregar el producto al carrito.');
      }
    } catch (err) {
      toast.error('Iniciá sesión para agregar productos al carrito.');
    }
  };

  const agregarPersonalizadaAlCarrito = async (itemPersonalizado) => {
    if (!token) {
      toast.error('Iniciá sesión para agregar un diseño al carrito.');
      return;
    }

    try {
      const res = await fetch(`${API_URL}/carrito/agregar-personalizado`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(itemPersonalizado)
      });

      if (res.ok) {
        toast.success('Diseño personalizado agregado al carrito.');
      } else {
        const data = await res.json();
        toast.error(data.mensaje || 'No se pudo agregar el diseño al carrito.');
      }
    } catch (err) {
      console.error('No se pudo agregar el diseño personalizado:', err);
      toast.error('No se pudo conectar con la tienda. El diseño no se agregó al carrito.');
    }
  };

  const eliminarCamiseta = async (id) => {
    const confirmado = await confirmarConToast('¿Querés eliminar este producto del catálogo?');
    if (!confirmado) return;

    try {
      const res = await fetch(`${API_URL}/camisetas/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.ok) {
        toast.success('Producto eliminado correctamente');
        setCamisetas(prev => prev.filter(c => c._id !== id));
      } else {
        const data = await res.json();
        toast.error(data.mensaje || 'No se pudo eliminar');
      }
    } catch (err) {
      console.error(err);
      toast.error('Error al eliminar el producto');
    }
  };

  const cargarFavoritos = async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/favoritos`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) setFavoritos(data.map(f => f._id));
    } catch (err) {
      console.error("Error al cargar favoritos:", err);
    }
  };

  const toggleFavorito = async (camisetaId) => {
    try {
      if (!token) {
        toast.error("Iniciá sesión para guardar tus favoritos.");
        return;
      }

      const res = await fetch(`${API_URL}/favoritos/${camisetaId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();

      if (res.ok) {
        const estabaEnFavoritos = favoritos.includes(camisetaId);
        setFavoritos(data.favoritos);

        if (estabaEnFavoritos) {
          toast.info("Producto quitado de favoritos.");
        } else {
          toast.success("Producto agregado a favoritos.");
        }
      } else {
        toast.error(data.mensaje || "Error al actualizar favoritos");
      }
    } catch (error) {
      console.error("❌ Error general en toggleFavorito:", error);
      toast.error("Error al comunicarse con el servidor");
    }
  };

  function WhatsAppWrapper() {
    const location = useLocation();
    const ocultarEn = ["/login", "/registro", "/perfil", "/admin", "/forgot-password"];
    const esReset = location.pathname.startsWith("/reset-password");

    if (!ocultarEn.includes(location.pathname) && !esReset) {
      return <WhatsAppButton />;
    }
    return null;
  }

  return (
    <>
      <ToastCompraEnInicio />
      <NotificacionesEnVivo usuario={usuario} token={token} />
      <div className="landing-page">
        <header className="header">
          <div className="header-container">
            <div className="header-inner">
              <Link to="/" className="logo-link" aria-label="ALBIGOL, inicio">
                <img src="/logo.png" alt="" className="logo-img" />
              </Link>
              <nav className="nav-menu">
                <Link to="/" className="nav-link">Inicio</Link>
                {usuario && <Link to="/carrito" className="nav-link">Carrito</Link>}
                {usuario && <Link to="/favoritos" className="nav-link">Favoritos</Link>}
                {usuario && <Link to="/historial" className="nav-link">Mis compras</Link>}
                {usuario?.rol === 'admin' && <Link to="/admin" className="nav-link">Administración</Link>}
                {usuario && <Link to="/contacto" className="nav-link">Contacto</Link>}
                {usuario && <Link to="/personalizar" className="nav-link">Personalizar</Link>}
              </nav>

              <div className="user-section">
                {usuario ? (
                  <>
                    <Link to="/perfil" className="perfil-user">
                      {usuario.foto && <img src={usuario.foto} alt="Perfil" className="user-avatar" />}
                      <span className="user-name">{usuario.nombre}</span>
                    </Link>
                    <button onClick={cerrarSesion} className="btn-logout">
                      Salir
                    </button>
                  </>
                ) : (
                  <Link to="/login" className="btn-login">
                    Iniciar sesión
                  </Link>
                )}
              </div>
            </div>
          </div>
        </header>

        <BannerBienvenida />
        <PublicidadDestacada productos={camisetas} esAdmin={usuario?.rol === 'admin'} />

        <WhatsAppWrapper />

        <main className="main-content">
          <Routes>
            <Route 
              path="/personalizar" 
              element={
                <PersonalizadorCamiseta 
                  usuarioAutenticado={!!usuario}
                  onAgregarAlCarrito={agregarPersonalizadaAlCarrito}
                />
              } 
            />
            <Route path="/login" element={<Login setUsuario={setUsuario} setToken={setToken} />} />
            <Route path="/registro" element={<Registro />} />
            
            <Route path="/favoritos" element={
              favoritos.length === 0 ? <p className="catalogo-mensaje">Guardá tus productos favoritos desde el catálogo.</p> : <div className="galeria">
                {camisetas.filter(cam => favoritos.includes(cam._id)).map(cam => (
                  <div key={cam._id} className="tarjeta">
                    <div className="contenedor-imagen">
                      <Link to={`/camiseta/${cam._id}`} className="product-card-image-link" aria-label={`Ver detalle de ${cam.nombre}`}>
                        <ImagenCamisetaHover camiseta={cam} alt={cam.nombre} />
                      </Link>
                    </div>
                    <Link to={`/camiseta/${cam._id}`} className="titulo-camiseta">{cam.nombre}</Link>
                    {(cam.marca || cam.equipo) && <p className="equipo-texto">{cam.marca && <span className="equipo-badge">{cam.marca}</span>} {cam.equipo && <span className="equipo-badge">{cam.equipo}</span>}</p>}
                    <p className="precio-texto">{formatoPrecio(cam.precio)}</p>
                  </div>
                ))}
              </div>
            } />

            <Route path="/contacto" element={<Contacto />} />

            <Route path="/" element={
              <>
                {usuario && usuario.rol === 'admin' && (
                  <div className="admin-form-container">
                    <div className="admin-form-toggle-row">
                      <div className="admin-form-toggle-copy">
                        <h3>Gestión del catálogo</h3>
                        <p>Sumá camisetas y artículos deportivos al catálogo.</p>
                      </div>
                      <button
                        type="button"
                        className="admin-form-toggle-button"
                        aria-expanded={mostrarFormularioCamiseta}
                        aria-controls={mostrarFormularioCamiseta ? 'formulario-alta-camiseta' : undefined}
                        onClick={() => setMostrarFormularioCamiseta((visible) => !visible)}
                      >
                        <span aria-hidden="true">{mostrarFormularioCamiseta ? '−' : '+'}</span>
                        {mostrarFormularioCamiseta ? 'Cerrar formulario' : 'Agregar producto'}
                      </button>
                    </div>
                    {mostrarFormularioCamiseta && (
                      <div id="formulario-alta-camiseta" className="admin-form-reveal">
                        <CamisetaForm onGuardar={publicarCamisetaAdmin} textoBoton="Publicar producto" />
                      </div>
                    )}
                  </div>
                )}

                <section className="coleccion-heading" id="catalogo">
                  <div>
                    <span className="section-eyebrow">EQUIPATE Y ALENTÁ</span>
                    <h2>{tituloColeccion}</h2>
                    <p>Camisetas y artículos deportivos para alentar, entrenar y jugar.</p>
                  </div>
                  <span className="collection-count">{camisetasVisibles.length} {camisetasVisibles.length === 1 ? 'artículo' : 'artículos'}</span>
                </section>

                <nav className="collection-nav" aria-label="Explorar colecciones de productos">
                  {coleccionesDisponibles.map((coleccion) => (
                    <button
                      type="button"
                      key={coleccion.id}
                      className={`collection-nav-button ${coleccionActiva === coleccion.id ? 'activa' : ''}`}
                      aria-pressed={coleccionActiva === coleccion.id}
                      onClick={() => cambiarColeccion(coleccion.id)}
                    >
                      {coleccion.nombre}
                    </button>
                  ))}
                </nav>

                <nav className="collection-nav product-category-nav" aria-label="Filtrar por tipo de producto">
                  <button
                    type="button"
                    className={`collection-nav-button ${categoriaProductoActiva === 'todas' ? 'activa' : ''}`}
                    aria-pressed={categoriaProductoActiva === 'todas'}
                    onClick={() => setCategoriaProductoActiva('todas')}
                  >Todos los artículos</button>
                  {categoriasProductoDisponibles.map((categoria) => (
                    <button
                      type="button"
                      key={categoria.id}
                      className={`collection-nav-button ${categoriaProductoActiva === categoria.id ? 'activa' : ''}`}
                      aria-pressed={categoriaProductoActiva === categoria.id}
                      onClick={() => setCategoriaProductoActiva(categoria.id)}
                    >{categoria.nombre}</button>
                  ))}
                </nav>

                <div className="toolbar-container">
                  <div className="search-box">
                    <span className="search-icon" aria-hidden="true"><FaSearch /></span>
                    <input
                      type="text"
                      placeholder="Buscar productos por nombre, marca o equipo..."
                      value={busqueda}
                      onChange={(e) => setBusqueda(e.target.value)}
                    />
                  </div>

                  <div className="filters-group">
                    <select className="select-custom" value={orden} onChange={(e) => setOrden(e.target.value)}>
                      <option value="">Ordenar por...</option>
                      <option value="novedades">Novedades primero</option>
                      <option value="precio_asc">Precio: Menor a Mayor</option>
                      <option value="precio_desc">Precio: Mayor a Menor</option>
                      <option value="estrellas">Más Valoradas</option>
                    </select>

                    <select className="select-custom" value={marcaFiltro} onChange={(e) => setMarcaFiltro(e.target.value)} aria-label="Filtrar por marca">
                      <option value="">Todas las marcas</option>
                      {marcasDisponibles.map((marca) => <option key={marca} value={marca}>{marca}</option>)}
                    </select>
                    <select className="select-custom" value={equipoFiltro} onChange={(e) => setEquipoFiltro(e.target.value)} aria-label="Filtrar por equipo">
                      <option value="">Todos los equipos</option>
                      {equiposDisponibles.map((equipo) => <option key={equipo} value={equipo}>{equipo}</option>)}
                    </select>
                    {coleccionActiva === 'temporada' && (
                      <select className="select-custom" value={temporadaFiltro} onChange={(e) => setTemporadaFiltro(e.target.value)} aria-label="Filtrar por temporada">
                        <option value="">Todas las temporadas</option>
                        {temporadasDisponibles.map((temporada) => <option key={temporada} value={temporada}>{temporada}</option>)}
                      </select>
                    )}
                  </div>
                </div>

                {cargandoCatalogo && <p className="catalogo-mensaje" role="status">Cargando productos…</p>}
                {!cargandoCatalogo && errorCatalogo && <div className="catalogo-mensaje" role="alert"><p>No pudimos cargar el catálogo.</p><button type="button" onClick={cargarCamisetas}>Intentar de nuevo</button></div>}
                {!cargandoCatalogo && !errorCatalogo && camisetas.length === 0 && <p className="catalogo-mensaje" role="status">Todavía no hay productos en el catálogo.</p>}
                <div className="galeria">
                  {camisetasVisibles.map((cam) => (
                      <div key={cam._id} className="tarjeta">
                        <div className="contenedor-imagen">
                          {token && (
                            <button
                              type="button"
                              className={`estrella-favorito ${favoritos.includes(cam._id) ? "activo" : ""}`}
                              aria-label={favoritos.includes(cam._id) ? `Quitar ${cam.nombre} de favoritos` : `Agregar ${cam.nombre} a favoritos`}
                              title={favoritos.includes(cam._id) ? 'Quitar de favoritos' : 'Agregar a favoritos'}
                              onClick={() => toggleFavorito(cam._id)}
                            >
                              <FaStar aria-hidden="true" />
                            </button>
                          )}
                          <Link to={`/camiseta/${cam._id}`} className="product-card-image-link" aria-label={`Ver detalle de ${cam.nombre}`}>
                            <ImagenCamisetaHover camiseta={cam} alt={cam.nombre} />
                          </Link>
                        </div>

                        <Link to={`/camiseta/${cam._id}`} className="titulo-camiseta">
                          {cam.nombre}
                        </Link>
                        {(cam.marca || cam.equipo) && <p className="equipo-texto">{cam.marca && <span className="equipo-badge">{cam.marca}</span>} {cam.equipo && <span className="equipo-badge">{cam.equipo}</span>}</p>}
                        <div className="catalog-product-tags" aria-label="Etiquetas del producto">
                            <span className="catalog-product-tag">{categoriasProductoDisponibles.find((categoria) => categoria.id === (cam.categoriaProducto || 'camiseta-futbol'))?.nombre || cam.categoriaProducto || 'Camisetas'}</span>
                            {cam.novedad && <span className="catalog-product-tag novedad">Novedad</span>}
                            {(Array.isArray(cam.categorias) ? cam.categorias : []).map((categoria) => (
                              <span className="catalog-product-tag" key={categoria}>{ETIQUETAS_CATEGORIA[categoria] || categoria}</span>
                            ))}
                            {cam.temporada && <span className="catalog-product-tag temporada">{cam.temporada}</span>}
                        </div>
                        <p className="precio-texto">{formatoPrecio(cam.precio)}</p>

                        <div className="seccion-rating rating-summary-compact" aria-label={`${(cam.promedioEstrellas || 0).toFixed(1)} de 5; ${(cam.valoraciones || []).length} valoraciones`}>
                          <span className="rating-score"><FaStar aria-hidden="true" /> {(cam.promedioEstrellas || 0).toFixed(1)}</span>
                          <small>{(cam.valoraciones || []).length
                            ? `${(cam.valoraciones || []).length} ${(cam.valoraciones || []).length === 1 ? 'opinión' : 'opiniones'}`
                            : 'Sin opiniones todavía'}</small>
                          <Link to={`/camiseta/${cam._id}`} className="rating-detail-link">Ver y valorar</Link>
                        </div>

                        <div className="meta-info">
                          <span className={`stock-badge ${cam.stock > 0 ? 'disponible' : 'agotado'}`}>
                            {cam.stock > 0 ? `${cam.stock} disponibles` : 'Sin stock'}
                          </span>
                          {usuario && coloresProducto(cam).length > 0 && (
                            <select
                              className="talle-select color-select"
                              aria-label={`Elegir color de ${cam.nombre}`}
                              value={colorSeleccionado[cam._id] || ''}
                              onChange={(e) => {
                                const color = e.target.value;
                                setColorSeleccionado((prev) => ({ ...prev, [cam._id]: color }));
                                setTalleSeleccionado((prev) => ({ ...prev, [cam._id]: '' }));
                              }}
                            >
                              <option value="">Color</option>
                              {coloresProducto(cam).map((color) => <option key={color} value={color}>{color}</option>)}
                            </select>
                          )}
                          {usuario && cam.talles?.length > 0 && (
                            <select
                              className="talle-select"
                              aria-label={`Elegir talle de ${cam.nombre}`}
                              onChange={(e) => setTalleSeleccionado(prev => ({
                                ...prev,
                                [cam._id]: e.target.value
                              }))}
                              value={talleSeleccionado[cam._id] || ''}
                            >
                              <option value="">Talle / variante</option>
                              {cam.talles?.map((t) => {
                                const color = colorSeleccionado[cam._id] || '';
                                const filaStock = cam.stockPorTalle?.find((fila) => fila.talle === t
                                  && String(fila.color || '').toLocaleLowerCase('es') === color.toLocaleLowerCase('es'));
                                const disponible = cam.stockPorTalle?.length ? Number(filaStock?.stock || 0) : Number(cam.stock || 0);
                                return <option key={t} value={t} disabled={disponible < 1}>{t}{disponible < 1 ? ' · agotado' : ` · ${disponible} disponibles`}</option>;
                              })}
                            </select>
                          )}
                        </div>

                        {usuario && (
                          <div className="acciones-tarjeta">
                            {cam.stock > 0 ? (
                              <button type="button" className="btn-agregar" disabled={(coloresProducto(cam).length > 0 && !colorSeleccionado[cam._id]) || (cam.talles?.length > 0 && !talleSeleccionado[cam._id]) || (Boolean(cam.stockPorTalle?.length) && (Boolean(cam.talles?.length) ? Boolean(talleSeleccionado[cam._id]) : true) && (coloresProducto(cam).length ? Boolean(colorSeleccionado[cam._id]) : true) && stockDeVariante(cam, talleSeleccionado[cam._id] || '', colorSeleccionado[cam._id] || '') < 1)} onClick={() => agregarAlCarrito(cam._id)}>
                                <FaShoppingCart aria-hidden="true" />
                                <span>Agregar al carrito</span>
                              </button>
                            ) : (
                              <button type="button" className="btn-agregar" disabled>
                                Sin Stock
                              </button>
                            )}

                            {usuario?.rol === 'admin' && (
                              <button
                                type="button"
                                className="btn-eliminar-icon"
                                onClick={() => eliminarCamiseta(cam._id)}
                                title="Eliminar producto"
                              >
                                <FaTrashAlt aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  {!cargandoCatalogo && camisetas.length > 0 && camisetasVisibles.length === 0 && <p className="catalogo-mensaje" role="status">No encontramos productos con esos filtros. Probá otra categoría o quitá algún filtro.</p>}
                </div>

                <GaleriaReferentes />
              </>
            } />

            <Route path="/camiseta/:id" element={<DetalleCamiseta />} />
            <Route path="/carrito" element={<Carrito />} />
            <Route path="/pago-exitoso" element={<PagoExitoso />} />
            <Route path="/perfil" element={<Perfil usuario={usuario} setUsuario={setUsuario} />} />
            <Route path="/historial" element={<Historial />} />
            {usuario?.rol === 'admin' && <Route path="/admin" element={<AdminPanel recargar={cargarCamisetas} />} />}
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password/:token" element={<ResetPassword />} />
            {usuario?.rol === 'admin' && <Route path="/admin/cupones" element={<AdminCupones />} />}
          </Routes>
        </main>

        <footer className="footer">
          <div className="footer-socials">
            <h2>Seguinos en redes</h2>
            <div className="footer-social-links">
              {REDES_SOCIALES.map(({ nombre, url, Icono }) => (
                <a key={nombre} href={url} target="_blank" rel="noreferrer" aria-label={`ALBIGOL en ${nombre}`} title={nombre}>
                  <Icono aria-hidden="true" /> <span>{nombre}</span>
                </a>
              ))}
            </div>
          </div>
          <p>&copy; {new Date().getFullYear()} ALBIGOL - Todos los derechos reservados.</p>
        </footer>
      </div>
      <ChatbotWidget />
      <ToastContainer
        position="top-center"
        autoClose={8000}
        newestOnTop
        limit={3}
        closeOnClick={false}
        pauseOnHover
        pauseOnFocusLoss
        draggable={false}
        transition={TransicionToastAlbigol}
        theme="dark"
        toastClassName="albigol-toast"
      />
    </>
  );
}

function App() {
  return (
    <Router>
      <AppContenido />
    </Router>
  );
}

export default App;
