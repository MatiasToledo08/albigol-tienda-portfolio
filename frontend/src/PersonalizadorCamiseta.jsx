import API_URL from './config';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { toast } from 'react-toastify';
import PersonalizadorEquipacion3D from './PersonalizadorEquipacion3D';

const TALLES_PRENDAS_PERSONALIZADAS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];
const MAX_CAMISETAS_POR_PEDIDO = 30;
const OPCIONES_PATRON = [
  ['liso', 'Liso'], ['bastones', 'Bastones'], ['franja', 'Franja horizontal'], ['banda', 'Banda diagonal'],
  ['mitad', 'Mitad y mitad'], ['cuadros', 'Cuadros'], ['zigzag', 'Zigzag'], ['degradado', 'Degradado'],
];
const TONOS_PIEL = ['#f4d7bd', '#dfb393', '#c89170', '#ad765d', '#87563f', '#603d2d'];
const COLORES_UNIFORME = [
  { nombre: 'Azul', valor: '#0b3c85' },
  { nombre: 'Celeste', valor: '#38bdf8' },
  { nombre: 'Rojo', valor: '#dc2626' },
  { nombre: 'Verde', valor: '#16a34a' },
  { nombre: 'Amarillo', valor: '#facc15' },
  { nombre: 'Naranja', valor: '#f97316' },
  { nombre: 'Violeta', valor: '#7c3aed' },
  { nombre: 'Negro', valor: '#111827' },
  { nombre: 'Blanco', valor: '#f8fafc' },
];
const CLAVE_BORRADOR_PERSONALIZACION = 'albigol-customizer-draft-v1';

function leerBorradorPersonalizacion() {
  try {
    const borrador = JSON.parse(window.localStorage.getItem(CLAVE_BORRADOR_PERSONALIZACION) || 'null');
    return borrador?.version === 1 && borrador.configuracion && typeof borrador.configuracion === 'object'
      ? borrador.configuracion
      : {};
  } catch {
    return {};
  }
}

function guardarBorradorPersonalizacion(configuracion) {
  try {
    window.localStorage.setItem(CLAVE_BORRADOR_PERSONALIZACION, JSON.stringify({
      version: 1,
      actualizadoEn: new Date().toISOString(),
      configuracion,
    }));
    return true;
  } catch {
    return false;
  }
}

export default function PersonalizadorCamiseta({ 
  camisetaId, 
  tallesDisponibles = ['S', 'M', 'L', 'XL', 'XXL'],
  telefonoWhatsApp = "542645184793",
  usuarioAutenticado = false, 
  onAgregarAlCarrito = () => {} 
}) {
  const [borradorInicial] = useState(leerBorradorPersonalizacion);
  const talleInicial = tallesDisponibles.includes(borradorInicial.talleIndividual)
    ? borradorInicial.talleIndividual
    : tallesDisponibles[1] || tallesDisponibles[0] || 'M';
  const jugadoresGuardados = Array.isArray(borradorInicial.jugadores) ? borradorInicial.jugadores.slice(0, MAX_CAMISETAS_POR_PEDIDO) : [];
  const jugadoresIniciales = jugadoresGuardados.length
    ? jugadoresGuardados.map((jugador, indice) => ({
      id: Number.isFinite(Number(jugador?.id)) && Number(jugador.id) > 0 ? Number(jugador.id) : indice + 1,
      nombre: String(jugador?.nombre || ''),
      numero: String(jugador?.numero || '').replace(/\D/g, '').slice(0, 2),
      talle: tallesDisponibles.includes(String(jugador?.talle || '').toUpperCase()) ? String(jugador.talle).toUpperCase() : talleInicial,
      esArquero: Boolean(jugador?.esArquero),
    }))
    : [{ id: 1, nombre: '', numero: '', talle: talleInicial, esArquero: false }];
  const uniformeCanvasRef = useRef(null);
  const [modelo3DListo, setModelo3DListo] = useState(false);
  const registrarCanvasUniforme = useCallback((canvas) => { uniformeCanvasRef.current = canvas; }, []);
  const marcarModelo3DListo = useCallback(() => setModelo3DListo(true), []);

  // 2. Modo Pedido: 'individual' o 'equipo'
  const [modoPedido, setModoPedido] = useState(['individual', 'equipo'].includes(borradorInicial.modoPedido) ? borradorInicial.modoPedido : 'individual');
  const [nombrePedido, setNombrePedido] = useState(String(borradorInicial.nombrePedido || ''));
  const [prendasPersonalizadas, setPrendasPersonalizadas] = useState({
    pantalones: { activo: false, colorPrincipal: '#263449', colorSecundario: '#ffffff', patron: 'liso', ...(borradorInicial.prendasPersonalizadas?.pantalones || {}) },
    medias: { activo: false, colorPrincipal: '#f2f4f7', colorSecundario: '#263449', patron: 'liso', ...(borradorInicial.prendasPersonalizadas?.medias || {}) },
  });
  const [tallesPrendas, setTallesPrendas] = useState(borradorInicial.tallesPrendas || {});
  const [preciosPrendas, setPreciosPrendas] = useState({ camiseta: 18000, patrocinadores: 2000, escudo: 0, numeroFrente: 0, nombreEspalda: 0, numeroEspalda: 0, pantalones: 0, medias: 0 });
  const [tonoPiel, setTonoPiel] = useState(borradorInicial.tonoPiel || '#ad765d');
  const [decoracionPantalon, setDecoracionPantalon] = useState({
    numeroFrente: true,
    numeroLado: 'izquierdo',
    numeroTamano: 100,
    incluirEscudo: false,
    escudoUrl: null,
    escudoLado: 'derecho',
    escudoTamano: 100,
    patrocinadorIzquierdo: null,
    patrocinadorDerecho: null,
    tamanoPatrocinadorIzquierdo: 100,
    tamanoPatrocinadorDerecho: 100,
    ...(borradorInicial.decoracionPantalon || {}),
  });

  // 3. Configuración General
  const [talleIndividual, setTalleIndividual] = useState(talleInicial);
  const [patron, setPatron] = useState(borradorInicial.patron || 'bastones'); 

  // --- Estado del diseño del Arquero ---
  const [patronArquero, setPatronArquero] = useState(borradorInicial.patronArquero || 'liso');
  const [coloresArquero, setColoresArquero] = useState({
    principal: '#22c55e',
    secundario: '#ffffff',
    colorNombre: '#ffffff',
    colorNumero: '#ffffff',
    ...(borradorInicial.coloresArquero || {}),
  });

  // 4. Lista de Jugadores (Modo Equipo)
  const [jugadores, setJugadores] = useState(jugadoresIniciales);
  const [jugadorSeleccionadoIndex, setJugadorSeleccionadoIndex] = useState(Math.min(Number(borradorInicial.jugadorSeleccionadoIndex) || 0, jugadoresIniciales.length - 1));

  // 5. Colores
  const [colores, setColores] = useState({
    principal: '#0b3c85',
    secundario: '#ffffff',
    colorNombre: '#ffffff',
    colorNumero: '#fbbf24',
    ...(borradorInicial.colores || {}),
  });

  // 6. Escudo y Tamaño
  const [escudoUrl, setEscudoUrl] = useState(borradorInicial.escudoUrl || null);
  const [escudoTamano, setEscudoTamano] = useState(Number(borradorInicial.escudoTamano) || 42);
  const [escudoLadoCamiseta, setEscudoLadoCamiseta] = useState(borradorInicial.escudoLadoCamiseta || 'izquierdo');
  const [numeroFrenteUbicacion, setNumeroFrenteUbicacion] = useState(borradorInicial.numeroFrenteUbicacion || 'centro');
  const [numeroCamisetaTamano, setNumeroCamisetaTamano] = useState(Math.max(65, Math.min(120, Number(borradorInicial.numeroCamisetaTamano) || 85)));
  const [nombreCamisetaTamano, setNombreCamisetaTamano] = useState(Math.max(70, Math.min(125, Number(borradorInicial.nombreCamisetaTamano) || 100)));

  // 7. Patrocinadores Independientes y Tamaños
  const [patrocinadores, setPatrocinadores] = useState({
    frente: null,
    tamanoFrente: 120,
    mangaIzquierda: null,
    tamanoMangaIzquierda: 36,
    mangaDerecha: null,
    tamanoMangaDerecha: 36,
    espaldaBaja: null,
    tamanoEspaldaBaja: 100,
    ...(borradorInicial.patrocinadores || {}),
  });

  // 8. Estampado Individual
  const [espaldaIndividual, setEspaldaIndividual] = useState({
    nombre: '',
    numero: '',
    tipografiaNombre: "'Bebas Neue', sans-serif",
    tipografiaNumero: "'Anton', sans-serif",
    incluirNumeroFrente: true,
    ...(borradorInicial.espaldaIndividual || {}),
  });

  // Tipografías compartidas para modo equipo
  const [tipografiaNombre, setTipografiaNombre] = useState(borradorInicial.tipografiaNombre || "'Bebas Neue', sans-serif");
  const [tipografiaNumero, setTipografiaNumero] = useState(borradorInicial.tipografiaNumero || "'Anton', sans-serif");
  const [tipografiasCanvasCargadas, setTipografiasCanvasCargadas] = useState('');
  const [incluirNumeroFrenteEquipo, setIncluirNumeroFrenteEquipo] = useState(borradorInicial.incluirNumeroFrenteEquipo ?? true);

  // Estado de bloqueo anti doble-clic
  const [guardando, setGuardando] = useState(false);
  const borradorActualRef = useRef(null);
  const avisoPersistenciaRef = useRef(false);
  borradorActualRef.current = {
    modoPedido,
    nombrePedido,
    prendasPersonalizadas,
    tallesPrendas,
    tonoPiel,
    decoracionPantalon,
    talleIndividual,
    patron,
    patronArquero,
    coloresArquero,
    jugadores,
    jugadorSeleccionadoIndex,
    colores,
    escudoUrl,
    escudoTamano,
    escudoLadoCamiseta,
    numeroFrenteUbicacion,
    numeroCamisetaTamano,
    nombreCamisetaTamano,
    patrocinadores,
    espaldaIndividual,
    tipografiaNombre,
    tipografiaNumero,
    incluirNumeroFrenteEquipo,
  };

  useEffect(() => {
    const temporizador = window.setTimeout(() => {
      const guardado = guardarBorradorPersonalizacion(borradorActualRef.current);
      if (guardado) avisoPersistenciaRef.current = false;
      else if (!avisoPersistenciaRef.current) {
        avisoPersistenciaRef.current = true;
        toast.warning('No se pudo guardar este borrador en el navegador. Podés conservarlo agregándolo al carrito.');
      }
    }, 250);
    return () => window.clearTimeout(temporizador);
  }, [modoPedido, nombrePedido, prendasPersonalizadas, tallesPrendas, tonoPiel, decoracionPantalon, talleIndividual, patron, patronArquero, coloresArquero, jugadores, jugadorSeleccionadoIndex, colores, escudoUrl, escudoTamano, escudoLadoCamiseta, numeroFrenteUbicacion, numeroCamisetaTamano, nombreCamisetaTamano, patrocinadores, espaldaIndividual, tipografiaNombre, tipografiaNumero, incluirNumeroFrenteEquipo]);

  useEffect(() => {
    const guardarAlSalir = () => { guardarBorradorPersonalizacion(borradorActualRef.current); };
    window.addEventListener('pagehide', guardarAlSalir);
    return () => {
      window.removeEventListener('pagehide', guardarAlSalir);
      guardarAlSalir();
    };
  }, []);

  useEffect(() => {
    let activo = true;
    fetch(`${API_URL}/personalizacion/precios`)
      .then((respuesta) => respuesta.ok ? respuesta.json() : null)
      .then((precios) => {
        if (activo && precios) setPreciosPrendas((actuales) => Object.fromEntries(Object.keys(actuales).map((clave) => [clave, Number(precios[clave] ?? actuales[clave]) || 0])));
      })
      .catch(() => {});
    return () => { activo = false; };
  }, []);

  //CÁLCULOS DE PRECIO
  const tieneSponsors = patrocinadores.frente || patrocinadores.mangaIzquierda || patrocinadores.mangaDerecha || patrocinadores.espaldaBaja;

  const cantidadCamisetas = modoPedido === 'individual' ? 1 : jugadores.length;
  const miembrosActivos = modoPedido === 'equipo' ? jugadores : [{ id: 'individual', nombre: espaldaIndividual.nombre, numero: espaldaIndividual.numero, talle: talleIndividual }];
  const tallePrendaDe = (tipo, miembro) => tallesPrendas[`${tipo}:${miembro.id}`] || miembro.talle || talleIndividual || 'M';
  const prendasActivas = Object.entries(prendasPersonalizadas).filter(([, prenda]) => prenda.activo);
  const prendasParaPedido = prendasActivas.map(([tipo, prenda]) => ({
    tipo,
    precioUnitario: Number(preciosPrendas[tipo]) || 0,
    colorPrincipal: prenda.colorPrincipal,
    colorSecundario: prenda.colorSecundario,
    patron: prenda.patron,
    talles: miembrosActivos.map((miembro) => tallePrendaDe(tipo, miembro)),
  }));
  const totalAdicionales = prendasParaPedido.reduce((total, prenda) => total + prenda.precioUnitario * cantidadCamisetas, 0);
  const prendasSinPrecio = prendasParaPedido.filter((prenda) => prenda.precioUnitario <= 0);
  
  let porcentajeDescuento = 0;
  if (modoPedido === 'equipo') {
    if (cantidadCamisetas >= 20) porcentajeDescuento = 0.20;
    else if (cantidadCamisetas >= 10) porcentajeDescuento = 0.15;
    else if (cantidadCamisetas >= 5) porcentajeDescuento = 0.10;
  }

  const numeroFrenteActivo = modoPedido === 'individual' ? espaldaIndividual.incluirNumeroFrente : incluirNumeroFrenteEquipo;
  const cantidadConNombre = miembrosActivos.filter((miembro) => String(miembro.nombre || '').trim()).length;
  const cantidadConNumeroEspalda = miembrosActivos.filter((miembro) => String(miembro.numero || '').trim()).length;
  const cantidadConNumeroFrente = numeroFrenteActivo ? cantidadConNumeroEspalda : 0;
  const adicionalesCompartidos = ((tieneSponsors ? Number(preciosPrendas.patrocinadores) || 0 : 0)
    + (escudoUrl ? Number(preciosPrendas.escudo) || 0 : 0)) * cantidadCamisetas;
  const adicionalesPorEstampado = cantidadConNombre * (Number(preciosPrendas.nombreEspalda) || 0)
    + cantidadConNumeroEspalda * (Number(preciosPrendas.numeroEspalda) || 0)
    + cantidadConNumeroFrente * (Number(preciosPrendas.numeroFrente) || 0);
  const precioTotalFinal = (cantidadCamisetas * (Number(preciosPrendas.camiseta) || 0) + adicionalesCompartidos + adicionalesPorEstampado) * (1 - porcentajeDescuento);
  const precioTotalConjunto = precioTotalFinal + totalAdicionales;

  const actualizarPrendaPersonalizada = (tipo, campo, valor) => {
    setPrendasPersonalizadas((actuales) => ({ ...actuales, [tipo]: { ...actuales[tipo], [campo]: valor } }));
  };

  const handleImageUpload = (e, key) => {
    const file = e.target.files[0];
    if (file) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        toast.error('Usá una imagen JPG, PNG o WebP para el escudo o patrocinador.');
        e.target.value = '';
        return;
      }
      if (file.size > 8 * 1024 * 1024) {
        toast.error('La imagen debe pesar menos de 8 MB.');
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const imagen = new Image();
        imagen.onload = () => {
          const escala = Math.min(1, 1024 / Math.max(imagen.naturalWidth, imagen.naturalHeight));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(imagen.naturalWidth * escala));
          canvas.height = Math.max(1, Math.round(imagen.naturalHeight * escala));
          const contexto = canvas.getContext('2d');
          contexto.drawImage(imagen, 0, 0, canvas.width, canvas.height);
          const optimizada = canvas.toDataURL('image/webp', 0.9);
          if (key === 'escudo') setEscudoUrl(optimizada);
          else if (key === 'escudoPantalon') setDecoracionPantalon((actual) => ({ ...actual, escudoUrl: optimizada, incluirEscudo: true }));
          else if (key === 'patrocinadorPantalonIzquierdo' || key === 'patrocinadorPantalonDerecho') {
            const campo = key === 'patrocinadorPantalonIzquierdo' ? 'patrocinadorIzquierdo' : 'patrocinadorDerecho';
            setDecoracionPantalon((actual) => ({ ...actual, [campo]: optimizada }));
          } else setPatrocinadores((actual) => ({ ...actual, [key]: optimizada }));
        };
        imagen.onerror = () => toast.error('No se pudo leer la imagen. Elegí un archivo PNG, JPG o WebP válido.');
        imagen.src = String(reader.result || '');
      };
      reader.onerror = () => toast.error('No se pudo leer el archivo de imagen.');
      reader.readAsDataURL(file);
    }
  };

  // CRUD Jugadores
  const agregarJugador = () => {
    if (jugadores.length >= MAX_CAMISETAS_POR_PEDIDO) {
      toast.info(`El pedido admite hasta ${MAX_CAMISETAS_POR_PEDIDO} camisetas.`);
      return;
    }
    const nuevoId = jugadores.length > 0 ? Math.max(...jugadores.map(j => j.id)) + 1 : 1;
    setJugadores([...jugadores, { id: nuevoId, nombre: '', numero: '', talle: talleInicial, esArquero: false }]);
    setJugadorSeleccionadoIndex(jugadores.length);
  };

  const actualizarJugador = (index, campo, valor) => {
    const copia = [...jugadores];
    if (campo === 'esArquero') {
      copia[index][campo] = valor;
    } else {
      copia[index][campo] = campo === 'numero' ? valor.replace(/\D/g, '').slice(0, 2) : valor.toUpperCase();
    }
    setJugadores(copia);
  };

  const eliminarJugador = (index) => {
    if (jugadores.length <= 1) return;
    const copia = jugadores.filter((_, i) => i !== index);
    setJugadores(copia);
    setJugadorSeleccionadoIndex((seleccionado) => (
      seleccionado === index ? Math.min(index, copia.length - 1) : seleccionado > index ? seleccionado - 1 : seleccionado
    ));
  };

  const quitarImagenPersonalizada = (key) => {
    if (key === 'escudo') {
      setEscudoUrl(null);
      setDecoracionPantalon((actual) => actual.escudoUrl ? actual : { ...actual, incluirEscudo: false });
    } else if (key === 'escudoPantalon') {
      setDecoracionPantalon((actual) => ({ ...actual, escudoUrl: null, incluirEscudo: false }));
    } else if (key === 'patrocinadorPantalonIzquierdo' || key === 'patrocinadorPantalonDerecho') {
      const campo = key === 'patrocinadorPantalonIzquierdo' ? 'patrocinadorIzquierdo' : 'patrocinadorDerecho';
      setDecoracionPantalon((actual) => ({ ...actual, [campo]: null }));
    } else {
      setPatrocinadores((actual) => ({ ...actual, [key]: null }));
    }
    document.querySelectorAll(`[data-customizer-image="${key}"]`).forEach((input) => { input.value = ''; });
  };

  const enviarPedidoWhatsApp = () => {
    let mensaje = `⚽ *NUEVO PEDIDO DE CAMISETAS*\n\n`;
    mensaje += `*Modo:* ${modoPedido === 'equipo' ? 'Pedido para Equipo' : 'Unidad Individual'}\n`;
    mensaje += `*Modelo Base:* Patrón ${patron.toUpperCase()}\n`;
    mensaje += `*Colores:* Base ${colores.principal} | Secundario ${colores.secundario}\n`;
    mensaje += `*Sponsors incluidos:* ${tieneSponsors ? `Sí ($${(Number(preciosPrendas.patrocinadores) || 0).toLocaleString('es-AR')} por camiseta)` : 'No'}\n\n`;

    if (modoPedido === 'individual') {
      mensaje += `*DETALLE DE CAMISETA:*\n`;
      mensaje += `• Talle: ${talleIndividual}\n`;
      mensaje += `• Nombre: ${espaldaIndividual.nombre || 'Sin nombre'}\n`;
      mensaje += `• Número: ${espaldaIndividual.numero || 'Sin número'}\n`;
      mensaje += `• Número en Pecho: ${espaldaIndividual.incluirNumeroFrente ? 'Sí' : 'No'}\n\n`;
    } else {
      mensaje += `*PLANTEL (${jugadores.length} JUGADORES):*\n`;
      jugadores.forEach((j, i) => {
        const rol = j.esArquero ? '(ARQ)' : '';
        mensaje += `${i + 1}. ${j.nombre || 'S/N'} #${j.numero || '0'} - Talle ${j.talle} ${rol}\n`;
      });
      mensaje += `\n*Número en Pecho:* ${incluirNumeroFrenteEquipo ? 'Sí' : 'No'}\n\n`;
    }

    if (prendasPersonalizadas.pantalones.activo) {
      const cantidadPatrocinadoresPantalon = [decoracionPantalon.patrocinadorIzquierdo, decoracionPantalon.patrocinadorDerecho].filter(Boolean).length;
      mensaje += `*PANTALÓN:* ${decoracionPantalon.numeroFrente ? `número delantero (${decoracionPantalon.numeroLado}) por integrante` : 'sin número'} · ${decoracionPantalon.incluirEscudo ? `escudo delantero (${decoracionPantalon.escudoLado})` : 'sin escudo'} · ${cantidadPatrocinadoresPantalon} patrocinador(es) traseros\n`;
    }

    if (porcentajeDescuento > 0) {
      mensaje += `*Descuento Aplicado:* ${porcentajeDescuento * 100}%\n`;
    }
    prendasParaPedido.forEach((prenda) => {
      mensaje += `*${prenda.tipo === 'pantalones' ? 'PANTALÓN' : 'MEDIAS'} PERSONALIZADAS:* ${prenda.patron} · ${prenda.talles.join(', ')} · $${(prenda.precioUnitario * cantidadCamisetas).toLocaleString('es-AR')}\n`;
    });
    mensaje += `*TOTAL ESTIMADO:* $${precioTotalConjunto.toLocaleString('es-AR')}\n\n`;
    mensaje += `_Escribo para consultar disponibilidad y coordinar el pedido personalizado._`;

    const url = `https://wa.me/${telefonoWhatsApp}?text=${encodeURIComponent(mensaje)}`;
    window.open(url, '_blank');
  };

const manejarAgregarCarrito = async (e) => {
  if (e && e.preventDefault) e.preventDefault();
  if (guardando) return;
  if (!modelo3DListo) {
    toast.info('Esperá a que termine de cargar la vista del uniforme.');
    return;
  }
  if (prendasSinPrecio.length) {
    toast.error('El precio de las prendas personalizadas todavía no está configurado en Administración.');
    return;
  }
  setGuardando(true);

  const token = localStorage.getItem("token");
  if (!token) {
    toast.error("Iniciá sesión para agregar tu diseño al carrito.");
    setGuardando(false);
    return;
  }

  try {
    const capturarUniforme3D = () => {
      const origen = uniformeCanvasRef.current;
      if (!origen?.width || !origen?.height) return '';
      try {
        const captura = document.createElement('canvas');
        captura.width = 768;
        captura.height = 768;
        const contexto = captura.getContext('2d');
        if (!contexto) return '';
        contexto.fillStyle = '#0a1724';
        contexto.fillRect(0, 0, captura.width, captura.height);
        const lado = Math.min(origen.width, origen.height);
        const x = (origen.width - lado) / 2;
        const y = (origen.height - lado) / 2;
        contexto.drawImage(origen, x, y, lado, lado, 0, 0, captura.width, captura.height);
        return captura.toDataURL('image/webp', 0.82);
      } catch (error) {
        console.warn('No se pudo guardar la vista 3D del uniforme.', error);
        return '';
      }
    };
    const esperarRender3D = () => new Promise((resolve) => {
      window.requestAnimationFrame(() => window.requestAnimationFrame(resolve));
    });

    let detallesCustomConImagenes = [];

    if (modoPedido === "individual") {
      await esperarRender3D();
      const imagenUniforme3D = capturarUniforme3D();
      if (!imagenUniforme3D) throw new Error('No se pudo guardar la vista del uniforme. Volvé a intentarlo.');
      detallesCustomConImagenes = [{
        talle: talleIndividual,
        nombre: espaldaIndividual.nombre,
        numero: espaldaIndividual.numero,
        esArquero: false,
        configuracion3D: obtenerConfiguracion3DParaJugador({ nombre: espaldaIndividual.nombre, numero: espaldaIndividual.numero, esArquero: false }),
        imagenUniforme3D
      }];
    } else {
      // Guardamos el índice donde estaba posicionado el usuario para restaurarlo al final
      const indexOriginal = jugadorSeleccionadoIndex;

      // Iteramos jugador por jugador cambiando el índice de selección de forma controlada
      const tempDetalles = [];
      try {
        for (let i = 0; i < jugadores.length; i++) {
          setJugadorSeleccionadoIndex(i);
          await new Promise(resolve => setTimeout(resolve, 120));
          await esperarRender3D();

          const imagenUniforme3D = capturarUniforme3D();
          if (!imagenUniforme3D) throw new Error(`No se pudo guardar la vista del uniforme de ${jugadores[i].nombre || `integrante ${i + 1}`}. Volvé a intentarlo.`);
          tempDetalles.push({
            ...jugadores[i],
            configuracion3D: obtenerConfiguracion3DParaJugador(jugadores[i]),
            imagenUniforme3D,
          });
        }
      } finally {
        // Aunque falle una captura, dejamos seleccionado al integrante que el usuario estaba viendo.
        setJugadorSeleccionadoIndex(indexOriginal);
        await new Promise(resolve => setTimeout(resolve, 120));
      }

      detallesCustomConImagenes = tempDetalles;
    }

    const imagenUniformeGeneral = detallesCustomConImagenes[0]?.imagenUniforme3D || '';
    if (!imagenUniformeGeneral) throw new Error('No se pudo guardar la vista del uniforme. Volvé a intentarlo.');

    const itemCarrito = {
      esPersonalizada: true,
      precioCalculado: precioTotalConjunto,
      nombrePedido: nombrePedido.trim() || 'Pedido personalizado',
      prendasPersonalizadas: prendasParaPedido,
      incluyeSponsors: Boolean(tieneSponsors),
      cantidad: modoPedido === "individual" ? (cantidadCamisetas || 1) : jugadores.length,
      talle: modoPedido === "individual" ? talleIndividual : "Varios (Equipo)",
      personalizacion: {
        modeloBase: patronActivo,
        tonoPiel,
        escudoUrl,
        escudoLadoCamiseta,
        patrocinadores,
        configuracion3D: configuracion3DCompartida,
        pantalon: prendasPersonalizadas.pantalones.activo ? {
          numeroFrente: decoracionPantalon.numeroFrente,
          numeroLado: decoracionPantalon.numeroLado,
          numeroTamano: decoracionPantalon.numeroTamano,
          incluirEscudo: decoracionPantalon.incluirEscudo,
          escudoUrl: decoracionPantalon.incluirEscudo ? (decoracionPantalon.escudoUrl || escudoUrl) : null,
          escudoLado: decoracionPantalon.escudoLado,
          escudoTamano: decoracionPantalon.escudoTamano,
          patrocinadorIzquierdo: decoracionPantalon.patrocinadorIzquierdo,
          patrocinadorDerecho: decoracionPantalon.patrocinadorDerecho,
          tamanoPatrocinadorIzquierdo: decoracionPantalon.tamanoPatrocinadorIzquierdo,
          tamanoPatrocinadorDerecho: decoracionPantalon.tamanoPatrocinadorDerecho,
        } : null,
        colores: {
          principal: coloresActivos.principal,
          secundario: coloresActivos.secundario,
          colorNombre: coloresActivos.colorNombre,
          colorNumero: coloresActivos.colorNumero
        },
        frente: { tieneNumero: mostrarNumeroFrente, numero: jugadorActual.numero || "", ubicacion: numeroFrenteUbicacion },
        espalda: { nombre: jugadorActual.nombre || "", numero: jugadorActual.numero || "", tipografia: fuenteNombre, tipografiaNombre: fuenteNombre, tipografiaNumero: fuenteNumero, colorTexto: coloresActivos.colorNombre },
        equipacion: { prendasPersonalizadas: prendasParaPedido }
      },
      detallesCustom: detallesCustomConImagenes 
    };

    const response = await fetch(`${API_URL}/carrito/agregar-personalizado`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(itemCarrito)
    });
    const respuesta = await response.json();

    if (response.ok) {
      toast.success(`¡Diseño agregado al carrito! Total vigente: $${Number(respuesta.precioCalculado || precioTotalConjunto).toLocaleString('es-AR')}.`);
    } else {
      toast.error(respuesta.mensaje || "No se pudo agregar el diseño al carrito.");
    }
  } catch (error) {
    console.error("Error al enviar pedido:", error);
    toast.error(error.message || "No se pudo conectar con la tienda. El diseño no se agregó al carrito.");
  } finally {
    setGuardando(false);
  }
};

  //LÓGICA DE VARIABLES ACTIVAS SEGÚN EL JUGADOR SELECCIONADO
  const jugadorActual = modoPedido === 'individual'
    ? { nombre: espaldaIndividual.nombre, numero: espaldaIndividual.numero, esArquero: false }
    : jugadores[jugadorSeleccionadoIndex] || { nombre: '', numero: '', esArquero: false };

  const esArqueroActual = modoPedido === 'equipo' && jugadorActual.esArquero;
  const coloresActivos = esArqueroActual ? coloresArquero : colores;
  const patronActivo = esArqueroActual ? patronArquero : patron;
  const cambiarColorActivo = (campo, valor) => {
    if (esArqueroActual) setColoresArquero((actual) => ({ ...actual, [campo]: valor }));
    else setColores((actual) => ({ ...actual, [campo]: valor }));
  };

  const mostrarNumeroFrente = modoPedido === 'individual' ? espaldaIndividual.incluirNumeroFrente : incluirNumeroFrenteEquipo;
  const fuenteNombre = modoPedido === 'individual' ? espaldaIndividual.tipografiaNombre : tipografiaNombre;
  const fuenteNumero = modoPedido === 'individual' ? espaldaIndividual.tipografiaNumero : tipografiaNumero;
  const claveTipografiasCanvas = `${fuenteNombre}|${fuenteNumero}`;
  const tipografiasCanvasListas = tipografiasCanvasCargadas === claveTipografiasCanvas;
  const configuracion3DCompartida = {
    fuenteNombre,
    fuenteNumero,
    numeroFrente: mostrarNumeroFrente,
    numeroFrenteUbicacion,
    numeroTamano: numeroCamisetaTamano,
    nombreTamano: nombreCamisetaTamano,
    tonoPiel,
    escudoTamano,
    escudoLadoCamiseta,
    tienePantalon: prendasPersonalizadas.pantalones.activo,
    tieneMedias: prendasPersonalizadas.medias.activo,
    numeroPantalonLado: decoracionPantalon.numeroLado,
    numeroPantalonTamano: decoracionPantalon.numeroTamano,
    escudoPantalonLado: decoracionPantalon.escudoLado,
    escudoPantalonTamano: decoracionPantalon.escudoTamano,
    mostrarNumeroPantalon: decoracionPantalon.numeroFrente,
  };
  const obtenerConfiguracion3DParaJugador = (jugador) => {
    const esArquero = modoPedido === 'equipo' && Boolean(jugador?.esArquero);
    const coloresJugador = esArquero ? coloresArquero : colores;
    const patronJugador = esArquero ? patronArquero : patron;
    return {
      ...configuracion3DCompartida,
      nombre: jugador?.nombre || '',
      numero: jugador?.numero || '',
      esArquero,
      colorPrincipal: coloresJugador.principal,
      colorSecundario: coloresJugador.secundario,
      colorTexto: coloresJugador.colorNombre,
      colorNumero: coloresJugador.colorNumero,
      patron: patronJugador,
      colorPantalon: esArquero ? coloresArquero.principal : prendasPersonalizadas.pantalones.activo ? prendasPersonalizadas.pantalones.colorPrincipal : '#263449',
      colorPantalonSecundario: esArquero ? coloresArquero.secundario : prendasPersonalizadas.pantalones.activo ? prendasPersonalizadas.pantalones.colorSecundario : '#ffffff',
      patronPantalon: esArquero ? patronArquero : prendasPersonalizadas.pantalones.activo ? prendasPersonalizadas.pantalones.patron : 'liso',
      colorMedias: esArquero ? coloresArquero.principal : prendasPersonalizadas.medias.activo ? prendasPersonalizadas.medias.colorPrincipal : '#f2f5f8',
      colorMediasSecundario: esArquero ? coloresArquero.secundario : prendasPersonalizadas.medias.activo ? prendasPersonalizadas.medias.colorSecundario : '#263449',
      patronMedias: esArquero ? patronArquero : prendasPersonalizadas.medias.activo ? prendasPersonalizadas.medias.patron : 'liso',
      numeroPantalon: decoracionPantalon.numeroFrente ? (jugador?.numero || '') : '',
    };
  };
  const obtenerConfiguracion3DActual = (jugador) => ({
    ...obtenerConfiguracion3DParaJugador(jugador),
    fuenteNombre: tipografiasCanvasListas ? fuenteNombre : 'Arial, sans-serif',
    fuenteNumero: tipografiasCanvasListas ? fuenteNumero : 'Arial, sans-serif',
    escudoUrl,
    escudoLadoCamiseta,
    escudoTamano,
    patrocinadores,
    escudoPantalonUrl: decoracionPantalon.incluirEscudo ? (decoracionPantalon.escudoUrl || escudoUrl) : null,
    patrocinadoresPantalon: {
      izquierdo: decoracionPantalon.patrocinadorIzquierdo,
      derecho: decoracionPantalon.patrocinadorDerecho,
      tamanoIzquierdo: decoracionPantalon.tamanoPatrocinadorIzquierdo,
      tamanoDerecho: decoracionPantalon.tamanoPatrocinadorDerecho,
    },
  });

  useEffect(() => {
    let vigente = true;
    const cargarFuentes = async () => {
      if (!document.fonts?.load) {
        setTipografiasCanvasCargadas(claveTipografiasCanvas);
        return;
      }
      try {
        await Promise.all([
          document.fonts.load(`700 52px ${fuenteNombre}`),
          document.fonts.load(`700 174px ${fuenteNumero}`),
        ]);
      } catch (error) {
        console.warn('Se usará una fuente de respaldo para la personalización.', error);
      }
      if (vigente) setTipografiasCanvasCargadas(claveTipografiasCanvas);
    };
    void cargarFuentes();
    return () => { vigente = false; };
  }, [claveTipografiasCanvas, fuenteNombre, fuenteNumero]);

  return (
    <div className="customizer-page" style={{ display: 'grid', gridTemplateColumns: '1.1fr 0.9fr', gap: '2rem', padding: '1.5rem', color: '#fff', fontFamily: 'system-ui, sans-serif' }}>
      <div className="customizer-heading">
        <span className="section-eyebrow">HECHO A TU MEDIDA</span>
        <h1>Diseñá tu uniforme</h1>
        <p>Elegí los colores, agregá tu nombre y armá el uniforme. El borrador se guarda en este navegador para que puedas retomarlo al volver.</p>
      </div>
      
      <div className="customizer-preview">
        <PersonalizadorEquipacion3D configuracion={obtenerConfiguracion3DActual(jugadorActual)} onCanvasReady={registrarCanvasUniforme} onModeloListo={marcarModelo3DListo} />
        {modoPedido === 'equipo' && (
          <div className="customizer-preview-player">
            Vista del integrante: <strong>{jugadorActual.nombre || 'Sin nombre'} · #{jugadorActual.numero || '—'}{esArqueroActual ? ' · Arquero' : ''}</strong>
          </div>
        )}
      </div>
      {/* PANEL DERECHO: Controles */}
      <div className="customizer-controls" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', maxHeight: '82vh', overflowY: 'auto', paddingRight: '5px' }}>
        
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', background: '#0f172a', padding: '4px', borderRadius: '8px', border: '1px solid #334155' }}>
          <button
            type="button"
            onClick={() => setModoPedido('individual')}
            aria-pressed={modoPedido === 'individual'}
            style={{
              padding: '10px', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold',
              background: modoPedido === 'individual' ? '#2563eb' : 'transparent', color: '#fff'
            }}
          >
            Individual
          </button>
          <button
            type="button"
            onClick={() => setModoPedido('equipo')}
            aria-pressed={modoPedido === 'equipo'}
            style={{
              padding: '10px', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold',
              background: modoPedido === 'equipo' ? '#2563eb' : 'transparent', color: '#fff'
            }}
          >
            Para Equipo
          </button>
        </div>

        <label className="customizer-order-name">
          <span>Nombre del pedido o del equipo</span>
          <input value={nombrePedido} onChange={(event) => setNombrePedido(event.target.value)} maxLength="80" placeholder="Ej.: Club Atlético San Juan" />
          <small>Este nombre aparecerá en el carrito y en el detalle de la compra.</small>
        </label>

        <section className="customizer-kit-options">
          <div><h4>Diseñá el conjunto</h4><p>Creá pantalones y medias a juego con la camiseta. Estas prendas se fabrican con este diseño y no se eligen del catálogo.</p></div>
          {[
            { tipo: 'pantalones', nombre: 'Pantalón personalizado' },
            { tipo: 'medias', nombre: 'Medias personalizadas' },
          ].map(({ tipo, nombre }) => {
            const prenda = prendasPersonalizadas[tipo];
            const precio = Number(preciosPrendas[tipo]) || 0;
            return <div className="customizer-kit-garment" key={tipo}>
              <label className="customizer-garment-toggle">
                <input type="checkbox" checked={prenda.activo} onChange={(event) => actualizarPrendaPersonalizada(tipo, 'activo', event.target.checked)} />
                <span><strong>{nombre}</strong><small>{precio > 0 ? `Se agrega al conjunto por $${precio.toLocaleString('es-AR')} cada uno` : 'Precio pendiente de configuración en Administración'}</small></span>
              </label>
              {prenda.activo && <>
                <div className="customizer-garment-design">
                  <label>Color principal<input type="color" value={prenda.colorPrincipal} onChange={(event) => actualizarPrendaPersonalizada(tipo, 'colorPrincipal', event.target.value)} /></label>
                  <label>Color secundario<input type="color" value={prenda.colorSecundario} onChange={(event) => actualizarPrendaPersonalizada(tipo, 'colorSecundario', event.target.value)} /></label>
                  <label>Diseño<select value={prenda.patron} onChange={(event) => actualizarPrendaPersonalizada(tipo, 'patron', event.target.value)}>{OPCIONES_PATRON.map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}</select></label>
                </div>
                <div className="customizer-kit-sizes">{miembrosActivos.map((miembro, indice) => <label key={`${tipo}-${miembro.id}`}>{modoPedido === 'equipo' ? (miembro.nombre || `Integrante ${indice + 1}`) : 'Talle'}
                  <select value={tallePrendaDe(tipo, miembro)} onChange={(event) => setTallesPrendas((actual) => ({ ...actual, [`${tipo}:${miembro.id}`]: event.target.value }))}>{TALLES_PRENDAS_PERSONALIZADAS.map((talle) => <option key={talle} value={talle}>{talle}</option>)}</select>
                </label>)}</div>
                {tipo === 'pantalones' && <div className="customizer-pants-back-options">
                  <h5>Personalización del pantalón</h5>
                  <label className="customizer-pants-toggle"><input type="checkbox" checked={decoracionPantalon.numeroFrente} onChange={(event) => setDecoracionPantalon((actual) => ({ ...actual, numeroFrente: event.target.checked }))} /> Mostrar el número adelante, sobre un lateral</label>
                  {decoracionPantalon.numeroFrente && <div className="customizer-pants-side-controls">
                    <label>Lado del número<select value={decoracionPantalon.numeroLado} onChange={(event) => setDecoracionPantalon((actual) => ({ ...actual, numeroLado: event.target.value }))}><option value="izquierdo">Izquierdo del jugador</option><option value="derecho">Derecho del jugador</option></select></label>
                    <label>Tamaño del número: {decoracionPantalon.numeroTamano}%<input type="range" min="70" max="150" step="5" value={decoracionPantalon.numeroTamano} onChange={(event) => setDecoracionPantalon((actual) => ({ ...actual, numeroTamano: Number(event.target.value) }))} /></label>
                  </div>}
                  <label className="customizer-pants-toggle"><input type="checkbox" checked={decoracionPantalon.incluirEscudo} disabled={!escudoUrl && !decoracionPantalon.escudoUrl} onChange={(event) => setDecoracionPantalon((actual) => ({ ...actual, incluirEscudo: event.target.checked }))} /> Agregar escudo adelante, sobre un lateral</label>
                  <label>Escudo para el pantalón<input data-customizer-image="escudoPantalon" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => handleImageUpload(event, 'escudoPantalon')} /><small>{decoracionPantalon.escudoUrl ? 'Se usará el archivo cargado para el pantalón.' : escudoUrl ? 'Podés reutilizar el escudo de la camiseta o subir uno distinto.' : 'Subí un escudo para poder incluirlo en el pantalón.'}</small></label>
                  {decoracionPantalon.escudoUrl && <div className="customizer-uploaded-logo"><img src={decoracionPantalon.escudoUrl} alt="Vista previa del escudo del pantalón" /><span>Escudo cargado</span><button type="button" onClick={() => quitarImagenPersonalizada('escudoPantalon')}>Quitar</button></div>}
                  {decoracionPantalon.incluirEscudo && <div className="customizer-pants-side-controls">
                    <label>Lado del escudo<select value={decoracionPantalon.escudoLado} onChange={(event) => setDecoracionPantalon((actual) => ({ ...actual, escudoLado: event.target.value }))}><option value="izquierdo">Izquierdo del jugador</option><option value="derecho">Derecho del jugador</option></select></label>
                    <label>Tamaño del escudo: {decoracionPantalon.escudoTamano}%<input type="range" min="50" max="150" step="5" value={decoracionPantalon.escudoTamano} onChange={(event) => setDecoracionPantalon((actual) => ({ ...actual, escudoTamano: Number(event.target.value) }))} /></label>
                  </div>}
                  <div className="customizer-pants-sponsors">
                    {[
                      ['patrocinadorIzquierdo', 'Patrocinador trasero izquierdo', 'patrocinadorPantalonIzquierdo', 'tamanoPatrocinadorIzquierdo'],
                      ['patrocinadorDerecho', 'Patrocinador trasero derecho', 'patrocinadorPantalonDerecho', 'tamanoPatrocinadorDerecho'],
                    ].map(([campo, etiqueta, clave, campoTamano]) => <div className="customizer-pants-sponsor" key={campo}>
                      <label>{etiqueta}<input data-customizer-image={clave} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => handleImageUpload(event, clave)} /></label>
                      {decoracionPantalon[campo] && <>
                        <div className="customizer-uploaded-logo"><img src={decoracionPantalon[campo]} alt={`Vista previa: ${etiqueta.toLowerCase()}`} /><span>Logo cargado</span></div>
                        <label className="customizer-pants-sponsor-size">Tamaño: {decoracionPantalon[campoTamano]}%
                          <input type="range" min="60" max="150" step="5" value={decoracionPantalon[campoTamano]} onChange={(event) => setDecoracionPantalon((actual) => ({ ...actual, [campoTamano]: Number(event.target.value) }))} />
                        </label>
                        <button type="button" onClick={() => quitarImagenPersonalizada(clave)}>Quitar logo</button>
                      </>}
                    </div>)}
                  </div>
                </div>}
              </>}
            </div>;
          })}
          {prendasSinPrecio.length > 0 && <small className="customizer-kit-empty">Para agregar las prendas elegidas al carrito, primero configurá sus precios en Administración → Personalización.</small>}
        </section>

        {modoPedido === 'equipo' ? (
          <div style={{ background: '#0f172a', padding: '0.8rem', borderRadius: '8px', border: '1px solid #3b82f6' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
              <h4 style={{ margin: 0, color: '#38bdf8' }}>Plantel del equipo ({jugadores.length}/{MAX_CAMISETAS_POR_PEDIDO})</h4>
              <button type="button" onClick={agregarJugador} disabled={jugadores.length >= MAX_CAMISETAS_POR_PEDIDO} style={{ background: '#16a34a', color: '#fff', border: 'none', padding: '7px 10px', borderRadius: '6px', cursor: jugadores.length >= MAX_CAMISETAS_POR_PEDIDO ? 'not-allowed' : 'pointer', fontSize: '0.8rem', fontWeight: 'bold', opacity: jugadores.length >= MAX_CAMISETAS_POR_PEDIDO ? 0.6 : 1 }}>
                {jugadores.length >= MAX_CAMISETAS_POR_PEDIDO ? 'Máximo alcanzado' : '+ Agregar jugador'}
              </button>
            </div>
            <small className="customizer-roster-hint">Elegí una fila para ver su camiseta en la maqueta.</small>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '180px', overflowY: 'auto' }}>
              {jugadores.map((jugador, idx) => (
                <div
                  key={jugador.id}
                  onClick={() => setJugadorSeleccionadoIndex(idx)}
                  onFocusCapture={() => setJugadorSeleccionadoIndex(idx)}
                  style={{
                    display: 'grid', gridTemplateColumns: '1fr 0.4fr 0.6fr 0.4fr 30px', gap: '6px', alignItems: 'center',
                    padding: '6px', background: jugadorSeleccionadoIndex === idx ? '#1e293b' : '#020617',
                    borderRadius: '4px', border: jugadorSeleccionadoIndex === idx ? '1px solid #38bdf8' : '1px solid transparent',
                    cursor: 'pointer'
                  }}
                >
                  <input
                    aria-label={`Nombre del integrante ${idx + 1}`}
                    type="text" placeholder="Nombre" value={jugador.nombre}
                    onChange={(e) => actualizarJugador(idx, 'nombre', e.target.value)}
                    style={{ padding: '4px', background: '#334155', color: '#fff', border: 'none', borderRadius: '3px', fontSize: '0.8rem' }}
                  />
                  <input
                    aria-label={`Número del integrante ${idx + 1}`}
                    type="text" placeholder="N°" value={jugador.numero}
                    onChange={(e) => actualizarJugador(idx, 'numero', e.target.value)}
                    style={{ padding: '4px', background: '#334155', color: '#fff', border: 'none', borderRadius: '3px', fontSize: '0.8rem', textAlign: 'center' }}
                  />
                  <select
                    aria-label={`Talle del integrante ${idx + 1}`}
                    value={jugador.talle} onChange={(e) => actualizarJugador(idx, 'talle', e.target.value)}
                    style={{ padding: '4px', background: '#334155', color: '#fff', border: 'none', borderRadius: '3px', fontSize: '0.8rem' }}
                  >
                    {tallesDisponibles.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                  
                  <label style={{ fontSize: '0.7rem', color: '#94a3b8', display: 'flex', alignItems: 'center' }}>
                    <input 
                      type="checkbox" 
                      aria-label={`Marcar integrante ${idx + 1} como arquero`}
                      checked={jugador.esArquero || false} 
                      onChange={(e) => actualizarJugador(idx, 'esArquero', e.target.checked)} 
                      style={{ marginRight: '4px' }}
                    />
                    Arq.
                  </label>

                  <button
                    type="button"
                    aria-label={`Eliminar integrante ${idx + 1}`}
                    onClick={(e) => { e.stopPropagation(); eliminarJugador(idx); }}
                    style={{ background: '#ef4444', color: '#fff', border: 'none', borderRadius: '3px', cursor: 'pointer', height: '24px' }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div>
            <label><b>Talle: </b></label>
            <select value={talleIndividual} onChange={(e) => setTalleIndividual(e.target.value)} style={{ padding: '6px 12px', background: '#334155', color: '#fff', border: 'none', borderRadius: '4px' }}>
              {tallesDisponibles.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
        )}

        <div>
          <label style={{ fontSize: '0.85rem' }}>Diseño base:</label>
            <select 
              value={patronActivo} 
              onChange={(e) => esArqueroActual ? setPatronArquero(e.target.value) : setPatron(e.target.value)} 
              style={{ width: '100%', padding: '6px', background: '#334155', color: '#fff', border: 'none', borderRadius: '4px' }}
            >
              <option value="bastones">Bastones</option>
              <option value="franja">Franja Horizontal</option>
              <option value="banda">Banda Diagonal</option>
              <option value="mitad">Mitad y mitad</option>
              <option value="cuadros">Cuadros</option>
              <option value="zigzag">Zigzag</option>
              <option value="degradado">Degradado</option>
              <option value="liso">Liso</option>
            </select>
        </div>

        <div style={{ background: '#0f172a', padding: '0.8rem', borderRadius: '8px', border: '1px solid #334155' }}>
          <h4 style={{ margin: '0 0 0.5rem 0' }}>Colores Base {esArqueroActual && '(Arquero)'}</h4>
          <div className="customizer-color-pickers">
            {[
              ['principal', 'Base'],
              ['secundario', 'Detalles'],
            ].map(([campo, etiqueta]) => (
              <div className="customizer-color-picker" key={campo}>
                <label style={{ fontSize: '0.8rem' }}>{etiqueta}
                  <input type="color" value={coloresActivos[campo]} onChange={(event) => cambiarColorActivo(campo, event.target.value)} />
                </label>
                <div className="customizer-color-presets" role="group" aria-label={`Colores sugeridos para ${etiqueta.toLocaleLowerCase('es')}`}>
                  {COLORES_UNIFORME.map((color) => (
                    <button
                      key={color.valor}
                      type="button"
                      title={color.nombre}
                      aria-label={`Elegir ${color.nombre} para ${etiqueta.toLocaleLowerCase('es')}`}
                      aria-pressed={String(coloresActivos[campo]).toLowerCase() === color.valor}
                      className={String(coloresActivos[campo]).toLowerCase() === color.valor ? 'is-selected' : ''}
                      style={{ backgroundColor: color.valor }}
                      onClick={() => cambiarColorActivo(campo, color.valor)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="customizer-skin-control">
          <div><strong>Tonalidad del jugador</strong><small>La textura y la iluminación de la piel se conservan al cambiarla.</small></div>
          <div className="customizer-skin-swatches">
            {TONOS_PIEL.map((tono) => <button key={tono} type="button" aria-label={`Tono de piel ${tono}`} title={tono} className={tonoPiel === tono ? 'is-selected' : ''} style={{ backgroundColor: tono }} onClick={() => setTonoPiel(tono)} />)}
            <label title="Elegir otro tono"><input aria-label="Elegir tonalidad de piel" type="color" value={tonoPiel} onChange={(event) => setTonoPiel(event.target.value)} /></label>
          </div>
        </div>

        <div style={{ background: '#0f172a', padding: '0.8rem', borderRadius: '8px', border: '1px solid #334155' }}>
          <h4 style={{ margin: '0 0 0.5rem 0' }}>Escudo del pecho</h4>
          <input data-customizer-image="escudo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => handleImageUpload(e, 'escudo')} style={{ fontSize: '0.8rem', width: '100%', marginBottom: '6px' }} />
          {escudoUrl && (
            <div style={{ display: 'grid', gap: '8px' }}>
              <div className="customizer-uploaded-logo"><img src={escudoUrl} alt="Vista previa del escudo de la camiseta" /><span>Escudo cargado</span><button type="button" onClick={() => quitarImagenPersonalizada('escudo')}>Quitar</button></div>
              <label style={{ display: 'grid', gap: '5px', fontSize: '0.8rem' }}>Lado del escudo
                <select value={escudoLadoCamiseta} onChange={(event) => setEscudoLadoCamiseta(event.target.value)} style={{ background: '#334155', color: '#fff', border: '1px solid #475569', borderRadius: '5px', padding: '6px' }}>
                  <option value="izquierdo">Izquierdo del jugador</option><option value="derecho">Derecho del jugador</option>
                </select>
              </label>
              <label style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                Tamaño:
                <input type="range" min="25" max="60" value={escudoTamano} onChange={(e) => setEscudoTamano(Number(e.target.value))} style={{ flex: 1 }} />
                <span>{escudoTamano}px</span>
              </label>
            </div>
          )}
        </div>

        <div style={{ background: '#0f172a', padding: '0.8rem', borderRadius: '8px', border: '1px solid #334155' }}>
          <h4 style={{ margin: '0 0 0.5rem 0' }}>Patrocinadores (+ $2.000)</h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem', fontSize: '0.8rem' }}>
            <div>
              <label><b>Frente / Pecho:</b></label>
              <input data-customizer-image="frente" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => handleImageUpload(e, 'frente')} style={{ width: '100%', fontSize: '0.75rem', marginTop: '2px' }} />
              {patrocinadores.frente && (
                <div className="customizer-sponsored-size">
                  <div className="customizer-uploaded-logo"><img src={patrocinadores.frente} alt="Vista previa del patrocinador del pecho" /><span>Logo cargado</span><button type="button" onClick={() => quitarImagenPersonalizada('frente')}>Quitar</button></div>
                  <span>Ancho:</span>
                  <input type="range" min="60" max="180" value={patrocinadores.tamanoFrente} onChange={(e) => setPatrocinadores({ ...patrocinadores, tamanoFrente: Number(e.target.value) })} style={{ flex: 1 }} />
                  <span>{patrocinadores.tamanoFrente}px</span>
                </div>
              )}
            </div>

            <div>
              <label><b>Manga izquierda del jugador:</b></label>
              <input data-customizer-image="mangaIzquierda" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => handleImageUpload(e, 'mangaIzquierda')} style={{ width: '100%', fontSize: '0.75rem', marginTop: '2px' }} />
              <small style={{ display: 'block', color: '#94a3b8', marginTop: '4px' }}>Se aplica sobre la cara lateral de la manga para verse al girar el uniforme.</small>
              {patrocinadores.mangaIzquierda && (
                <div className="customizer-sponsored-size">
                  <div className="customizer-uploaded-logo"><img src={patrocinadores.mangaIzquierda} alt="Vista previa del patrocinador de manga izquierda" /><span>Logo cargado</span><button type="button" onClick={() => quitarImagenPersonalizada('mangaIzquierda')}>Quitar</button></div>
                  <span>Tamaño:</span>
                  <input type="range" min="20" max="55" value={patrocinadores.tamanoMangaIzquierda} onChange={(e) => setPatrocinadores({ ...patrocinadores, tamanoMangaIzquierda: Number(e.target.value) })} style={{ flex: 1 }} />
                  <span>{patrocinadores.tamanoMangaIzquierda}px</span>
                </div>
              )}
            </div>

            <div>
              <label><b>Manga derecha del jugador:</b></label>
              <input data-customizer-image="mangaDerecha" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => handleImageUpload(e, 'mangaDerecha')} style={{ width: '100%', fontSize: '0.75rem', marginTop: '2px' }} />
              <small style={{ display: 'block', color: '#94a3b8', marginTop: '4px' }}>Se aplica sobre la cara lateral de la manga para verse al girar el uniforme.</small>
              {patrocinadores.mangaDerecha && (
                <div className="customizer-sponsored-size">
                  <div className="customizer-uploaded-logo"><img src={patrocinadores.mangaDerecha} alt="Vista previa del patrocinador de manga derecha" /><span>Logo cargado</span><button type="button" onClick={() => quitarImagenPersonalizada('mangaDerecha')}>Quitar</button></div>
                  <span>Tamaño:</span>
                  <input type="range" min="20" max="55" value={patrocinadores.tamanoMangaDerecha} onChange={(e) => setPatrocinadores({ ...patrocinadores, tamanoMangaDerecha: Number(e.target.value) })} style={{ flex: 1 }} />
                  <span>{patrocinadores.tamanoMangaDerecha}px</span>
                </div>
              )}
            </div>

            <div>
              <label><b>Espalda Baja:</b></label>
              <input data-customizer-image="espaldaBaja" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => handleImageUpload(e, 'espaldaBaja')} style={{ width: '100%', fontSize: '0.75rem', marginTop: '2px' }} />
              {patrocinadores.espaldaBaja && (
                <div className="customizer-sponsored-size">
                  <div className="customizer-uploaded-logo"><img src={patrocinadores.espaldaBaja} alt="Vista previa del patrocinador de la espalda" /><span>Logo cargado</span><button type="button" onClick={() => quitarImagenPersonalizada('espaldaBaja')}>Quitar</button></div>
                  <span>Ancho:</span>
                  <input type="range" min="60" max="160" value={patrocinadores.tamanoEspaldaBaja} onChange={(e) => setPatrocinadores({ ...patrocinadores, tamanoEspaldaBaja: Number(e.target.value) })} style={{ flex: 1 }} />
                  <span>{patrocinadores.tamanoEspaldaBaja}px</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div style={{ background: '#0f172a', padding: '0.8rem', borderRadius: '8px', border: '1px solid #334155' }}>
          <h4 style={{ margin: '0 0 0.5rem 0' }}>Estampado</h4>
          
          <label style={{ fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginBottom: '8px' }}>
            <input
              type="checkbox"
              checked={mostrarNumeroFrente}
              onChange={(e) => modoPedido === 'individual'
                ? setEspaldaIndividual({ ...espaldaIndividual, incluirNumeroFrente: e.target.checked })
                : setIncluirNumeroFrenteEquipo(e.target.checked)
              }
            />
            Mostrar número en el pecho
          </label>

          <label style={{ display: 'grid', gap: '5px', fontSize: '0.8rem', marginBottom: '8px' }}>
            Tamaño del número de la camiseta: {numeroCamisetaTamano}%
            <input type="range" min="65" max="120" step="5" value={numeroCamisetaTamano} onChange={(event) => setNumeroCamisetaTamano(Number(event.target.value))} />
          </label>

          <label style={{ display: 'grid', gap: '5px', fontSize: '0.8rem', marginBottom: '8px' }}>
            Tamaño del nombre en la espalda: {nombreCamisetaTamano}%
            <input type="range" min="70" max="125" step="5" value={nombreCamisetaTamano} onChange={(event) => setNombreCamisetaTamano(Number(event.target.value))} />
          </label>

          {mostrarNumeroFrente && <label style={{ display: 'grid', gap: '5px', fontSize: '0.8rem', marginBottom: '8px' }}>Ubicación del número en el pecho
            <select value={numeroFrenteUbicacion} onChange={(event) => setNumeroFrenteUbicacion(event.target.value)} style={{ background: '#334155', color: '#fff', border: '1px solid #475569', borderRadius: '5px', padding: '6px' }}>
              <option value="centro">Centro</option><option value="izquierdo">Lado izquierdo del jugador</option><option value="derecho">Lado derecho del jugador</option>
            </select>
          </label>}

          {modoPedido === 'individual' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <input
                type="text" placeholder="Nombre" maxLength={12} value={espaldaIndividual.nombre}
                onChange={(e) => setEspaldaIndividual({ ...espaldaIndividual, nombre: e.target.value.toUpperCase() })}
                style={{ width: '100%', padding: '6px', background: '#334155', color: '#fff', border: 'none', borderRadius: '4px' }}
              />
              <input
                type="text" placeholder="Número" maxLength={2} value={espaldaIndividual.numero}
                onChange={(e) => setEspaldaIndividual({ ...espaldaIndividual, numero: e.target.value.replace(/\D/g, '') })}
                style={{ width: '100%', padding: '6px', background: '#334155', color: '#fff', border: 'none', borderRadius: '4px' }}
              />
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '0.8rem', marginTop: '8px' }}>
            <label>Fuente Nombre:
              <select
                value={fuenteNombre}
                onChange={(e) => modoPedido === 'individual' ? setEspaldaIndividual({ ...espaldaIndividual, tipografiaNombre: e.target.value }) : setTipografiaNombre(e.target.value)}
                style={{ width: '100%', marginTop: '2px', background: '#334155', color: '#fff', border: 'none' }}
              >
                <option value="'Bebas Neue', sans-serif">Bebas Neue</option>
                <option value="'Anton', sans-serif">Anton</option>
                <option value="'Russo One', sans-serif">Russo One</option>
                <option value="'Graduate', cursive">Graduate</option>
                <option value="'Archivo Black', sans-serif">Archivo Black</option>
                <option value="'Bungee', sans-serif">Bungee</option>
                <option value="'Oswald', sans-serif">Oswald</option>
                <option value="'Staatliches', sans-serif">Staatliches</option>
                <option value="'Teko', sans-serif">Teko</option>
              </select>
            </label>
            <label>Fuente Número:
              <select
                value={fuenteNumero}
                onChange={(e) => modoPedido === 'individual' ? setEspaldaIndividual({ ...espaldaIndividual, tipografiaNumero: e.target.value }) : setTipografiaNumero(e.target.value)}
                style={{ width: '100%', marginTop: '2px', background: '#334155', color: '#fff', border: 'none' }}
              >
                <option value="'Anton', sans-serif">Anton</option>
                <option value="'Bebas Neue', sans-serif">Bebas Neue</option>
                <option value="'Russo One', sans-serif">Russo One</option>
                <option value="'Graduate', cursive">Graduate</option>
                <option value="'Archivo Black', sans-serif">Archivo Black</option>
                <option value="'Bungee', sans-serif">Bungee</option>
                <option value="'Oswald', sans-serif">Oswald</option>
                <option value="'Staatliches', sans-serif">Staatliches</option>
                <option value="'Teko', sans-serif">Teko</option>
              </select>
            </label>
          </div>

          <div style={{ display: 'flex', gap: '1rem', marginTop: '8px', fontSize: '0.8rem' }}>
            <label>Color Nombre: 
              <input type="color" value={coloresActivos.colorNombre} onChange={(e) => esArqueroActual ? setColoresArquero({ ...coloresArquero, colorNombre: e.target.value }) : setColores({ ...colores, colorNombre: e.target.value })} />
            </label>
            <label>Color Número: 
              <input type="color" value={coloresActivos.colorNumero} onChange={(e) => esArqueroActual ? setColoresArquero({ ...coloresArquero, colorNumero: e.target.value }) : setColores({ ...colores, colorNumero: e.target.value })} />
            </label>
          </div>
        </div>

        <div className="customizer-actions">
          <div className="customizer-actions-summary">
            <span>Total estimado del pedido</span>
            <strong>${precioTotalConjunto.toLocaleString('es-AR')}</strong>
            <small>{cantidadCamisetas} {cantidadCamisetas === 1 ? 'camiseta' : 'camisetas'} · {modoPedido === 'equipo' && porcentajeDescuento > 0 ? `${Math.round(porcentajeDescuento * 100)}% de descuento · ` : ''}${prendasParaPedido.length ? 'incluye las prendas del conjunto' : 'incluye personalización'}</small>
          </div>
          <div className="customizer-action-buttons" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button
            type="button"
            onClick={manejarAgregarCarrito}
            disabled={guardando || !modelo3DListo || !tipografiasCanvasListas || prendasSinPrecio.length > 0}
            style={{
              padding: '12px', 
              backgroundColor: guardando || !modelo3DListo || !tipografiasCanvasListas || prendasSinPrecio.length > 0 ? '#64748b' : '#3b82f6', 
              color: '#fff', 
              border: 'none', 
              borderRadius: '6px',
              fontSize: '0.95rem', 
              fontWeight: 'bold', 
              cursor: guardando || !modelo3DListo || !tipografiasCanvasListas || prendasSinPrecio.length > 0 ? 'not-allowed' : 'pointer', 
              display: 'flex', 
              alignItems: 'center',
              justifyContent: 'center', 
              gap: '8px',
              opacity: guardando || !modelo3DListo || !tipografiasCanvasListas || prendasSinPrecio.length > 0 ? 0.7 : 1
            }}
          >
            <span>🛒</span> {guardando ? "Guardando diseño..." : !modelo3DListo ? 'Preparando vista 3D…' : !tipografiasCanvasListas ? 'Cargando tipografías…' : prendasSinPrecio.length ? 'Configurá el precio en Administración' : `Agregar al Carrito ($${precioTotalConjunto.toLocaleString('es-AR')})`}
          </button>

          <button
            type="button"
            onClick={enviarPedidoWhatsApp}
            style={{
              padding: '12px', backgroundColor: '#25D366', color: '#fff', border: 'none', borderRadius: '6px',
              fontSize: '0.95rem', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center',
              justifyContent: 'center', gap: '8px'
            }}
          >
            <span>💬</span> Pedir por WhatsApp
          </button>

          
          </div>
        </div>

      </div>

    </div>
  );
}
