import React, { useEffect, useId, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import API_URL from './config';
import './CamisetaForm.css';

const TIPOS_CAMISETA = [
  { value: 'titular', label: 'Titular' },
  { value: 'suplente', label: 'Suplente' },
  { value: 'arquero', label: 'Arquero' },
  { value: 'otra', label: 'Otra opción' },
];
const CATEGORIAS_PRODUCTO = [
  { value: 'camiseta-futbol', label: 'Camisetas de fútbol' },
  { value: 'botines', label: 'Botines' },
  { value: 'medias', label: 'Medias de fútbol' },
  { value: 'pantalones', label: 'Pantalones' },
  { value: 'indumentaria', label: 'Otra indumentaria' },
  { value: 'accesorios', label: 'Accesorios' },
  { value: 'equipamiento', label: 'Equipamiento deportivo' },
  { value: 'otros', label: 'Otros artículos deportivos' },
];
const TALLES_ROPA = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];
const TALLES_BOTINES = Array.from({ length: 12 }, (_, indice) => String(indice + 35));
const TALLES_MEDIAS = ['ÚNICO', 'S', 'M', 'L', 'XL'];
const CATEGORIAS_CAMISETA = [
  { value: 'retro', label: 'Retro' },
  { value: 'manga-larga', label: 'Manga larga' },
  { value: 'edicion-especial', label: 'Edición especial' },
];
const NOMBRES_CATEGORIA_CAMISETA = Object.fromEntries(CATEGORIAS_CAMISETA.map(({ value, label }) => [value, label]));
const NOMBRES_TIPO = {
  titular: 'Camiseta titular',
  suplente: 'Camiseta suplente',
  arquero: 'Camiseta de arquero',
};

function tipoInicial(camiseta) {
  if (camiseta?.tipoCamiseta) return camiseta.tipoCamiseta;
  const nombre = String(camiseta?.nombre || '').toLowerCase();
  if (nombre.includes('suplente')) return 'suplente';
  if (nombre.includes('arquero')) return 'arquero';
  if (nombre.includes('titular')) return 'titular';
  return 'otra';
}

function imagenesIniciales(camiseta) {
  return [...new Set([camiseta?.imagen, ...(camiseta?.imagenes || [])].filter(Boolean))];
}

function claveVariante(talle, color = '') {
  return `${String(talle || '').trim().toUpperCase()}\u0000${String(color || '').trim().toLocaleLowerCase('es')}`;
}

function fragmentoSku(valor) {
  return String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 18) || 'UNICO';
}

function opcionesUnicas(...listas) {
  return [...new Map(listas.flat().map((opcion) => String(opcion || '').trim().replace(/\s+/g, ' ')).filter(Boolean)
    .map((opcion) => [opcion.toLocaleLowerCase('es'), opcion])).values()];
}

function categoriaInicial(producto) {
  return producto?.categoriaProducto || 'camiseta-futbol';
}

export default function CamisetaForm({
  initialData = null,
  onGuardar,
  onCancelar,
  textoBoton = 'Publicar producto',
}) {
  const tipoInicialCamiseta = tipoInicial(initialData);
  const idFormulario = useId().replace(/:/g, '');
  const idCampoMarca = `${idFormulario}-marca`;
  const idCampoEquipo = `${idFormulario}-equipo`;
  const [categoriaProducto, setCategoriaProducto] = useState(categoriaInicial(initialData));
  const [categoriasProducto, setCategoriasProducto] = useState(() => opcionesUnicas([initialData?.categoriaProducto]));
  const [nuevaCategoriaProducto, setNuevaCategoriaProducto] = useState('');
  const [tipoCamiseta, setTipoCamiseta] = useState(tipoInicialCamiseta);
  const [tiposCamiseta, setTiposCamiseta] = useState(() => [...new Set([...TIPOS_CAMISETA.map((tipo) => tipo.value), initialData?.tipoCamiseta].filter(Boolean))]);
  const [nuevoTipoCamiseta, setNuevoTipoCamiseta] = useState('');
  const [nombre, setNombre] = useState(initialData?.nombre || '');
  const [marca, setMarca] = useState(initialData?.marca || '');
  const [marcas, setMarcas] = useState(() => opcionesUnicas([initialData?.marca]));
  const [nuevaMarca, setNuevaMarca] = useState('');
  const [equipo, setEquipo] = useState(initialData?.equipo || '');
  const [equipos, setEquipos] = useState(() => opcionesUnicas([initialData?.equipo]));
  const [nuevoEquipo, setNuevoEquipo] = useState('');
  const [precio, setPrecio] = useState(initialData?.precio ?? '');
  const [stock, setStock] = useState(initialData?.stock ?? '');
  const [stockMinimo, setStockMinimo] = useState(initialData?.stockMinimo ?? 3);
  const [stockCritico, setStockCritico] = useState(Math.min(initialData?.stockCritico ?? 1, initialData?.stockMinimo ?? 3));
  const [stockAgotado, setStockAgotado] = useState(Math.min(initialData?.stockAgotado ?? 0, initialData?.stockCritico ?? 1, initialData?.stockMinimo ?? 3));
  const [proveedores, setProveedores] = useState([]);
  const [proveedor, setProveedor] = useState(String(initialData?.proveedor?._id || initialData?.proveedor || ''));
  const [codigoProveedor, setCodigoProveedor] = useState(initialData?.codigoProveedor || '');
  const [costoCompra, setCostoCompra] = useState(initialData?.costoCompra ?? '');
  const [monedaCosto, setMonedaCosto] = useState(initialData?.monedaCosto || 'ARS');
  const [motivoAjusteStock, setMotivoAjusteStock] = useState('');
  const [colores, setColores] = useState(() => [...new Map([...(initialData?.colores || []), ...(initialData?.stockPorTalle || []).map((fila) => fila.color).filter(Boolean)].map((color) => [color.toLocaleLowerCase('es'), color])).values()]);
  const [nuevoColor, setNuevoColor] = useState('');
  const [stockPorTalle, setStockPorTalle] = useState(() => Object.fromEntries(
    (initialData?.stockPorTalle || []).map((fila) => [claveVariante(fila.talle, fila.color), String(fila.stock)])
  ));
  const [skuPorVariante, setSkuPorVariante] = useState(() => Object.fromEntries(
    (initialData?.stockPorTalle || []).map((fila) => [claveVariante(fila.talle, fila.color), fila.sku || ''])
  ));
  const [gestionarStockPorTalle, setGestionarStockPorTalle] = useState(() => !initialData || Boolean(initialData?.stockPorTalle?.length || initialData?.colores?.length));
  const [descripcion, setDescripcion] = useState(initialData?.descripcion || '');
  const [novedad, setNovedad] = useState(Boolean(initialData?.novedad));
  const [categorias, setCategorias] = useState(initialData?.categorias || []);
  const [categoriasColeccion, setCategoriasColeccion] = useState(() => [...new Set([...CATEGORIAS_CAMISETA.map(({ value }) => value), ...(initialData?.categorias || [])])]);
  const [nuevaCategoriaColeccion, setNuevaCategoriaColeccion] = useState('');
  const [temporadas, setTemporadas] = useState(() => [...new Set([initialData?.temporada].filter(Boolean))]);
  const [nuevaTemporada, setNuevaTemporada] = useState('');
  const [temporada, setTemporada] = useState(initialData?.temporada || '');
  const [talles, setTalles] = useState(initialData?.talles || []);
  const [requiereTalle, setRequiereTalle] = useState((initialData?.talles || []).length > 0 || !initialData);
  const [nuevoTalle, setNuevoTalle] = useState('');
  const [imagenesExistentes, setImagenesExistentes] = useState(() => imagenesIniciales(initialData));
  const [archivos, setArchivos] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [portada, setPortada] = useState(() => {
    const iniciales = imagenesIniciales(initialData);
    return iniciales[0] ? `existente:${iniciales[0]}` : '';
  });
  const [guardando, setGuardando] = useState(false);
  const previewsActivas = useRef([]);
  const prefijoSku = useRef(initialData?._id ? String(initialData._id).slice(-8).toUpperCase() : Math.random().toString(36).slice(2, 10).toUpperCase());

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_URL}/catalogo/opciones`, { signal: controller.signal })
      .then((respuesta) => respuesta.ok ? respuesta.json() : null)
      .then((opciones) => {
        if (Array.isArray(opciones?.tiposCamiseta)) setTiposCamiseta([...new Set([...opciones.tiposCamiseta, initialData?.tipoCamiseta].filter(Boolean))]);
        if (Array.isArray(opciones?.categoriasColeccion)) setCategoriasColeccion([...new Set([...opciones.categoriasColeccion, ...(initialData?.categorias || [])])]);
        if (Array.isArray(opciones?.temporadas)) setTemporadas([...new Set([...opciones.temporadas, initialData?.temporada].filter(Boolean))]);
        if (Array.isArray(opciones?.marcas)) setMarcas(opcionesUnicas(opciones.marcas, [initialData?.marca]));
        if (Array.isArray(opciones?.equipos)) setEquipos(opcionesUnicas(opciones.equipos, [initialData?.equipo]));
        if (Array.isArray(opciones?.categoriasProducto)) setCategoriasProducto(opcionesUnicas(opciones.categoriasProducto, [initialData?.categoriaProducto]));
      })
      .catch((error) => { if (error.name !== 'AbortError') console.error('No se pudieron cargar las opciones del catálogo:', error); });
    fetch(`${API_URL}/proveedores`, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }, signal: controller.signal })
      .then((respuesta) => respuesta.ok ? respuesta.json() : [])
      .then((lista) => setProveedores(Array.isArray(lista) ? lista : []))
      .catch((error) => { if (error.name !== 'AbortError') console.error('No se pudieron cargar los proveedores:', error); });
    return () => controller.abort();
  }, [initialData?.categorias, initialData?.categoriaProducto, initialData?.equipo, initialData?.marca, initialData?.temporada, initialData?.tipoCamiseta]);

  useEffect(() => () => previewsActivas.current.forEach((url) => URL.revokeObjectURL(url)), []);

  const valorCategoria = categoriaProducto.trim();
  const opcionesCategoriaProducto = opcionesUnicas(CATEGORIAS_PRODUCTO.map(({ value }) => value), categoriasProducto)
    .map((value) => CATEGORIAS_PRODUCTO.find((opcion) => opcion.value === value) || { value, label: value });
  const opcionesBaseTalles = categoriaProducto === 'botines'
    ? TALLES_BOTINES
    : categoriaProducto === 'medias'
      ? TALLES_MEDIAS
      : ['accesorios', 'equipamiento', 'otros'].includes(categoriaProducto)
        ? []
        : TALLES_ROPA;
  const opcionesTalles = [...new Set([...opcionesBaseTalles, ...talles, ...(initialData?.talles || [])])];
  const coloresParaStock = colores.length ? colores : [''];
  const variantesParaStock = talles.flatMap((talle) => coloresParaStock.map((color) => ({ talle, color, clave: claveVariante(talle, color) })));
  const skuAutomatico = (talle, color) => `SKU-${prefijoSku.current}-${fragmentoSku(color)}-${fragmentoSku(talle)}`.slice(0, 80);
  const cantidadImagenes = imagenesExistentes.length + archivos.length;

  const cambiarCategoriaProducto = (categoria) => {
    setCategoriaProducto(categoria);
    if (['accesorios', 'equipamiento', 'otros'].includes(categoria)) {
      setRequiereTalle(false);
      setTalles([]);
      setColores([]);
    } else {
      setRequiereTalle(true);
    }
  };

  const cambiarArchivos = (event) => {
    const seleccionados = Array.from(event.target.files || []);
    event.target.value = '';
    if (!seleccionados.length) return;

    const imagenesValidas = seleccionados.filter((archivo) =>
      ['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type) && archivo.size <= 5 * 1024 * 1024
    );
    if (imagenesValidas.length !== seleccionados.length) {
      toast.error('Usá imágenes JPG, PNG o WebP de hasta 5 MB cada una.');
    }
    const disponibles = Math.max(0, 8 - cantidadImagenes);
    const aAgregar = imagenesValidas.slice(0, disponibles);
    if (aAgregar.length < imagenesValidas.length) toast.error('Cada producto puede tener hasta 8 fotos.');
    if (!aAgregar.length) return;

    const urls = aAgregar.map((archivo) => URL.createObjectURL(archivo));
    const siguientesArchivos = [...archivos, ...aAgregar];
    const siguientesPreviews = [...previews, ...urls];
    previewsActivas.current = siguientesPreviews;
    setArchivos(siguientesArchivos);
    setPreviews(siguientesPreviews);
    if (!portada) setPortada(`nueva:0`);
  };

  const quitarImagenExistente = (imagen) => {
    const restantes = imagenesExistentes.filter((actual) => actual !== imagen);
    setImagenesExistentes(restantes);
    if (portada === `existente:${imagen}`) {
      setPortada(restantes[0] ? `existente:${restantes[0]}` : (archivos.length ? 'nueva:0' : ''));
    }
  };

  const quitarArchivo = (indice) => {
    URL.revokeObjectURL(previews[indice]);
    const siguientesArchivos = archivos.filter((_, actual) => actual !== indice);
    const siguientesPreviews = previews.filter((_, actual) => actual !== indice);
    previewsActivas.current = siguientesPreviews;
    setArchivos(siguientesArchivos);
    setPreviews(siguientesPreviews);
    if (portada === `nueva:${indice}`) {
      setPortada(imagenesExistentes[0] ? `existente:${imagenesExistentes[0]}` : (siguientesArchivos.length ? 'nueva:0' : ''));
    } else if (portada.startsWith('nueva:')) {
      const anterior = Number(portada.slice(6));
      if (anterior > indice) setPortada(`nueva:${anterior - 1}`);
    }
  };

  const alternarTalle = (talle) => {
    setTalles((actuales) => actuales.includes(talle)
      ? actuales.filter((actual) => actual !== talle)
      : [...actuales, talle]);
    const coloresActivos = colores.length ? colores : [''];
    setStockPorTalle((actual) => ({
      ...actual,
      ...Object.fromEntries(coloresActivos.map((color) => [claveVariante(talle, color), actual[claveVariante(talle, color)] ?? '0'])),
    }));
  };

  const agregarColor = () => {
    const color = nuevoColor.trim().replace(/\s+/g, ' ');
    if (!color || colores.some((actual) => actual.toLocaleLowerCase('es') === color.toLocaleLowerCase('es'))) return;
    setColores((actuales) => [...actuales, color]);
    setGestionarStockPorTalle(true);
    setRequiereTalle(true);
    setNuevoColor('');
  };

  const alternarCategoria = (categoria) => {
    setCategorias((actuales) => actuales.includes(categoria)
      ? actuales.filter((actual) => actual !== categoria)
      : [...actuales, categoria]);
  };

  const agregarTallePersonalizado = () => {
    const talle = nuevoTalle.trim().toUpperCase();
    if (!talle || talles.includes(talle)) return;
    setTalles((actuales) => [...actuales, talle]);
    setStockPorTalle((actual) => ({ ...actual, [talle]: actual[talle] ?? '0' }));
    setNuevoTalle('');
  };

  const agregarTipoCamiseta = async () => {
    const tipo = nuevoTipoCamiseta.trim().replace(/\s+/g, ' ');
    if (!tipo) return;
    try {
      const respuesta = await fetch(`${API_URL}/catalogo/opciones/tipos-camiseta`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: JSON.stringify({ tipo }),
      });
      const resultado = await respuesta.json();
      if (!respuesta.ok) throw new Error(resultado.mensaje || 'No se pudo agregar el tipo.');
      setTiposCamiseta(resultado.tiposCamiseta || [...tiposCamiseta, tipo]);
      setTipoCamiseta(tipo);
      setNuevoTipoCamiseta('');
      toast.success('Tipo de camiseta agregado a las opciones.');
    } catch (error) {
      toast.error(error.message || 'No se pudo guardar el tipo.');
    }
  };

  const agregarCategoriaProducto = async () => {
    const categoria = nuevaCategoriaProducto.trim().replace(/\s+/g, ' ');
    if (!categoria) return;
    try {
      const respuesta = await fetch(`${API_URL}/catalogo/opciones/categorias-producto`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: JSON.stringify({ categoria }),
      });
      const resultado = await respuesta.json();
      if (!respuesta.ok) throw new Error(resultado.mensaje || 'No se pudo agregar la categoría.');
      const opciones = opcionesUnicas(resultado.categoriasProducto || [...categoriasProducto, categoria]);
      const guardada = opciones.find((opcion) => opcion.toLocaleLowerCase('es') === categoria.toLocaleLowerCase('es')) || categoria;
      setCategoriasProducto(opciones);
      setCategoriaProducto(guardada);
      cambiarCategoriaProducto(guardada);
      setNuevaCategoriaProducto('');
      toast.success('Categoría agregada a las opciones.');
    } catch (error) {
      toast.error(error.message || 'No se pudo guardar la categoría.');
    }
  };

  const agregarMarca = async () => {
    const valor = nuevaMarca.trim().replace(/\s+/g, ' ');
    if (!valor) return;
    try {
      const respuesta = await fetch(`${API_URL}/catalogo/opciones/marcas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: JSON.stringify({ marca: valor }),
      });
      const resultado = await respuesta.json();
      if (!respuesta.ok) throw new Error(resultado.mensaje || 'No se pudo agregar la marca.');
      const opcionesActualizadas = opcionesUnicas(resultado.marcas || [...marcas, valor], [initialData?.marca]);
      const opcionGuardada = opcionesActualizadas.find((opcion) => opcion.toLocaleLowerCase('es') === valor.toLocaleLowerCase('es')) || valor;
      setMarcas(opcionesActualizadas);
      setMarca(opcionGuardada);
      setNuevaMarca('');
      toast.success('Marca agregada a las opciones.');
    } catch (error) {
      toast.error(error.message || 'No se pudo guardar la marca.');
    }
  };

  const agregarEquipo = async () => {
    const valor = nuevoEquipo.trim().replace(/\s+/g, ' ');
    if (!valor) return;
    try {
      const respuesta = await fetch(`${API_URL}/catalogo/opciones/equipos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: JSON.stringify({ equipo: valor }),
      });
      const resultado = await respuesta.json();
      if (!respuesta.ok) throw new Error(resultado.mensaje || 'No se pudo agregar el equipo.');
      const opcionesActualizadas = opcionesUnicas(resultado.equipos || [...equipos, valor], [initialData?.equipo]);
      const opcionGuardada = opcionesActualizadas.find((opcion) => opcion.toLocaleLowerCase('es') === valor.toLocaleLowerCase('es')) || valor;
      setEquipos(opcionesActualizadas);
      setEquipo(opcionGuardada);
      setNuevoEquipo('');
      toast.success('Equipo agregado a las opciones.');
    } catch (error) {
      toast.error(error.message || 'No se pudo guardar el equipo.');
    }
  };

  const agregarOpcionColeccion = async () => {
    const categoria = nuevaCategoriaColeccion.trim().replace(/\s+/g, ' ');
    if (!categoria) return;
    try {
      const respuesta = await fetch(`${API_URL}/catalogo/opciones/categorias-coleccion`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: JSON.stringify({ categoria }),
      });
      const resultado = await respuesta.json();
      if (!respuesta.ok) throw new Error(resultado.mensaje || 'No se pudo agregar la opción.');
      setCategoriasColeccion(resultado.categoriasColeccion || [...categoriasColeccion, categoria]);
      const categoriaGuardada = (resultado.categoriasColeccion || []).find((opcion) => opcion.toLocaleLowerCase('es') === categoria.toLocaleLowerCase('es')) || categoria;
      setCategorias((actuales) => actuales.includes(categoriaGuardada) ? actuales : [...actuales, categoriaGuardada]);
      setNuevaCategoriaColeccion('');
      toast.success('Opción agregada a la colección.');
    } catch (error) {
      toast.error(error.message || 'No se pudo guardar la opción.');
    }
  };

  const agregarTemporada = async () => {
    const nueva = nuevaTemporada.trim().replace(/\s+/g, ' ');
    if (!nueva) return;
    try {
      const respuesta = await fetch(`${API_URL}/catalogo/opciones/temporadas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: JSON.stringify({ temporada: nueva }),
      });
      const resultado = await respuesta.json();
      if (!respuesta.ok) throw new Error(resultado.mensaje || 'No se pudo agregar la temporada.');
      setTemporadas(resultado.temporadas || [...temporadas, nueva]);
      setTemporada((resultado.temporadas || []).find((opcion) => opcion.toLocaleLowerCase('es') === nueva.toLocaleLowerCase('es')) || nueva);
      setNuevaTemporada('');
      toast.success('Temporada agregada a las opciones.');
    } catch (error) {
      toast.error(error.message || 'No se pudo guardar la temporada.');
    }
  };

  const reiniciar = () => {
    previewsActivas.current.forEach((url) => URL.revokeObjectURL(url));
    previewsActivas.current = [];
    setCategoriaProducto('camiseta-futbol');
    setNuevaCategoriaProducto('');
    setTipoCamiseta('titular');
    setNombre('');
    setMarca('');
    setNuevaMarca('');
    setEquipo('');
    setNuevoEquipo('');
    setPrecio('');
    setStock('');
    setStockMinimo(3);
    setStockCritico(1);
    setStockAgotado(0);
    setProveedor('');
    setMotivoAjusteStock('');
    setColores([]);
    setNuevoColor('');
    setStockPorTalle({});
    setSkuPorVariante({});
    setGestionarStockPorTalle(true);
    setDescripcion('');
    setNovedad(false);
    setCategorias([]);
    setNuevaCategoriaColeccion('');
    setTemporada('');
    setNuevaTemporada('');
    setTalles([]);
    setRequiereTalle(true);
    setNuevoTalle('');
    setNuevoTipoCamiseta('');
    setImagenesExistentes([]);
    setArchivos([]);
    setPreviews([]);
    setPortada('');
  };

  const manejarEnvio = async (event) => {
    event.preventDefault();
    if (requiereTalle && talles.length === 0) {
      toast.error('Seleccioná al menos un talle o variante disponible.');
      return;
    }
    if (!valorCategoria) {
      toast.error('Indicá la categoría del artículo deportivo.');
      return;
    }
    if (cantidadImagenes === 0) {
      toast.error('Agregá al menos una foto del producto.');
      return;
    }
    if ((categoriaProducto !== 'camiseta-futbol' || !NOMBRES_TIPO[tipoCamiseta]) && !nombre.trim()) {
      toast.error('Indicá el nombre del producto.');
      return;
    }
    if (!requiereTalle && (!Number.isInteger(Number(stock)) || Number(stock) < 0)) {
      toast.error('Indicá un stock total entero igual o mayor que cero.');
      return;
    }
    if (requiereTalle && !gestionarStockPorTalle && (!Number.isInteger(Number(stock)) || Number(stock) < 0)) {
      toast.error('Indicá un stock total entero igual o mayor que cero.');
      return;
    }
    if (requiereTalle && gestionarStockPorTalle && variantesParaStock.some(({ clave }) => stockPorTalle[clave] === undefined || stockPorTalle[clave] === '' || !Number.isInteger(Number(stockPorTalle[clave])) || Number(stockPorTalle[clave]) < 0)) {
      toast.error('Indicá un stock entero para cada talle o variante.');
      return;
    }
    if (!Number.isInteger(Number(stockMinimo)) || Number(stockMinimo) < 0 || Number(stockMinimo) > 1000) {
      toast.error('El aviso de poco stock debe ser un entero entre 0 y 1000.');
      return;
    }
    if (!Number.isInteger(Number(stockCritico)) || Number(stockCritico) < 0 || Number(stockCritico) > Number(stockMinimo)
      || !Number.isInteger(Number(stockAgotado)) || Number(stockAgotado) < 0 || Number(stockAgotado) > Number(stockCritico)) {
      toast.error('Configurá los avisos en orden: preventivo ≥ crítico ≥ agotado.');
      return;
    }

    const filasStock = requiereTalle && gestionarStockPorTalle
      ? variantesParaStock.map(({ talle, color, clave }) => ({
        talle,
        color,
        sku: (skuPorVariante[clave] || skuAutomatico(talle, color)).trim(),
        stock: Number(stockPorTalle[clave]),
      }))
      : [];
    const skusNormalizados = filasStock.map((fila) => fila.sku.toLocaleLowerCase('es'));
    if (filasStock.some((fila) => !fila.sku || fila.sku.length > 80) || new Set(skusNormalizados).size !== skusNormalizados.length) {
      toast.error('Cada combinación necesita un SKU único de hasta 80 caracteres.');
      return;
    }

    const datos = new FormData();
    const nombreFinal = categoriaProducto === 'camiseta-futbol' && NOMBRES_TIPO[tipoCamiseta]
      ? NOMBRES_TIPO[tipoCamiseta]
      : nombre.trim();
    datos.append('nombre', nombreFinal);
    datos.append('categoriaProducto', valorCategoria);
    datos.append('tipoCamiseta', categoriaProducto === 'camiseta-futbol' ? tipoCamiseta : 'otra');
    datos.append('marca', marca.trim());
    datos.append('equipo', equipo.trim());
    datos.append('precio', String(precio));
    datos.append('stock', String(filasStock.length ? filasStock.reduce((total, fila) => total + fila.stock, 0) : stock));
    datos.append('stockMinimo', String(stockMinimo));
    datos.append('stockCritico', String(stockCritico));
    datos.append('stockAgotado', String(stockAgotado));
    datos.append('proveedor', proveedor);
    datos.append('codigoProveedor', codigoProveedor.trim());
    datos.append('costoCompra', String(costoCompra || 0));
    datos.append('monedaCosto', monedaCosto);
    datos.append('motivoAjusteStock', motivoAjusteStock.trim());
    datos.append('colores', JSON.stringify(colores));
    datos.append('stockPorTalle', JSON.stringify(filasStock));
    datos.append('descripcion', descripcion.trim());
    datos.append('novedad', String(novedad));
    datos.append('categorias', JSON.stringify(categorias));
    datos.append('temporada', temporada.trim());
    datos.append('talles', JSON.stringify(requiereTalle ? talles : []));
    datos.append('imagenesExistentes', JSON.stringify(imagenesExistentes));
    datos.append('imagenPrincipalExistente', portada.startsWith('existente:') ? portada.slice(10) : '');
    datos.append('imagenPrincipalNueva', portada.startsWith('nueva:') ? portada.slice(6) : '');
    archivos.forEach((archivo) => datos.append('imagenes', archivo));

    setGuardando(true);
    try {
      const guardado = await onGuardar(datos);
      if (guardado && !initialData) reiniciar();
    } catch (error) {
      toast.error(error.message || 'No se pudo guardar el producto.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form className="camiseta-form" onSubmit={manejarEnvio}>
      <div className="camiseta-form-heading">
        <div>
          <span className="section-eyebrow">CATÁLOGO</span>
          <h4>{initialData ? 'Editar producto' : 'Agregar producto'}</h4>
        </div>
        <span className="camiseta-form-step">Datos del producto</span>
      </div>

      <div className="camiseta-form-grid">
        <div className="camiseta-form-field">
          <span>Rubro del producto</span>
          <select value={categoriaProducto} onChange={(event) => cambiarCategoriaProducto(event.target.value)}>
            {opcionesCategoriaProducto.map((categoria) => <option key={categoria.value} value={categoria.value}>{categoria.label}</option>)}
          </select>
          <div className="camiseta-size-custom">
            <input value={nuevaCategoriaProducto} onChange={(event) => setNuevaCategoriaProducto(event.target.value)} maxLength="60" placeholder="Agregar categoría (ej.: Pelotas)" aria-label="Nueva categoría de producto" />
            <button type="button" onClick={agregarCategoriaProducto} disabled={!nuevaCategoriaProducto.trim()}>Agregar opción</button>
          </div>
        </div>
        {categoriaProducto === 'camiseta-futbol' && (
          <div className="camiseta-form-field">
            <label htmlFor="camiseta-tipo">Tipo de camiseta</label>
            <select id="camiseta-tipo" value={tipoCamiseta} onChange={(event) => setTipoCamiseta(event.target.value)}>
              {tiposCamiseta.map((tipo) => <option key={tipo} value={tipo}>{TIPOS_CAMISETA.find((opcion) => opcion.value === tipo)?.label || tipo}</option>)}
            </select>
            <div className="camiseta-size-custom">
              <input value={nuevoTipoCamiseta} onChange={(event) => setNuevoTipoCamiseta(event.target.value)} maxLength="80" placeholder="Agregar otro tipo (ej.: Edición aniversario)" aria-label="Agregar otro tipo de camiseta" />
              <button type="button" onClick={agregarTipoCamiseta} disabled={!nuevoTipoCamiseta.trim()}>Agregar opción</button>
            </div>
          </div>
        )}
        {(categoriaProducto !== 'camiseta-futbol' || !NOMBRES_TIPO[tipoCamiseta]) && (
          <label className="camiseta-form-field">
            <span>Nombre del producto</span>
            <input value={nombre} onChange={(event) => setNombre(event.target.value)} maxLength="160" placeholder="Ej.: Botines de fútbol" required />
          </label>
        )}
        <div className="camiseta-form-field">
          <label htmlFor={idCampoMarca}>Marca <small>(opcional)</small></label>
          <select id={idCampoMarca} value={marca} onChange={(event) => setMarca(event.target.value)}>
            <option value="">Seleccionar marca</option>
            {opcionesUnicas(marcas, [initialData?.marca]).map((opcion) => <option key={opcion} value={opcion}>{opcion}</option>)}
          </select>
          <div className="camiseta-catalog-option-add">
            <input value={nuevaMarca} onChange={(event) => setNuevaMarca(event.target.value)} maxLength="100" placeholder="Agregar marca (ej.: Adidas)" aria-label="Nueva marca" />
            <button type="button" onClick={agregarMarca} disabled={!nuevaMarca.trim()}>Agregar opción</button>
          </div>
        </div>
        <div className="camiseta-form-field">
          <label htmlFor={idCampoEquipo}>Equipo <small>(opcional)</small></label>
          <select id={idCampoEquipo} value={equipo} onChange={(event) => setEquipo(event.target.value)}>
            <option value="">Seleccionar equipo</option>
            {opcionesUnicas(equipos, [initialData?.equipo]).map((opcion) => <option key={opcion} value={opcion}>{opcion}</option>)}
          </select>
          <div className="camiseta-catalog-option-add">
            <input value={nuevoEquipo} onChange={(event) => setNuevoEquipo(event.target.value)} maxLength="100" placeholder="Agregar equipo (ej.: Argentina)" aria-label="Nuevo equipo" />
            <button type="button" onClick={agregarEquipo} disabled={!nuevoEquipo.trim()}>Agregar opción</button>
          </div>
        </div>
        <label className="camiseta-form-field">
          <span>Proveedor <small>(opcional)</small></span>
          <select value={proveedor} onChange={(event) => setProveedor(event.target.value)}>
            <option value="">Sin proveedor asignado</option>
            {proveedores.filter((item) => item.activo || String(item._id) === proveedor).map((item) => <option key={item._id} value={item._id}>{item.nombre}</option>)}
          </select>
          {!proveedores.length && <small>Podés cargar proveedores desde la pestaña Administración → Proveedores.</small>}
        </label>
        <label className="camiseta-form-field">
          <span>Código del producto en el proveedor <small>(opcional)</small></span>
          <input value={codigoProveedor} onChange={(event) => setCodigoProveedor(event.target.value)} maxLength="80" placeholder="Ej.: ART-482 / SKU del proveedor" />
        </label>
        <label className="camiseta-form-field">
          <span>Costo de compra <small>(opcional)</small></span>
          <span className="camiseta-price-input"><span>{monedaCosto === 'USD' ? 'US$' : '$'}</span><input type="number" min="0" step="0.01" value={costoCompra} onChange={(event) => setCostoCompra(event.target.value)} placeholder="0,00" /></span>
        </label>
        <label className="camiseta-form-field">
          <span>Moneda del costo</span>
          <select value={monedaCosto} onChange={(event) => setMonedaCosto(event.target.value)}><option value="ARS">Pesos argentinos (ARS)</option><option value="USD">Dólares (USD)</option></select>
        </label>
        <label className="camiseta-form-field">
          <span>Precio</span>
          <span className="camiseta-price-input"><span>$</span><input type="number" min="0.01" step="0.01" value={precio} onChange={(event) => setPrecio(event.target.value)} placeholder="0,00" required /></span>
        </label>
        <label className="camiseta-form-field">
          <span>Aviso preventivo de stock</span>
          <span className="camiseta-threshold-input"><input type="number" min="0" max="1000" step="1" value={stockMinimo} onChange={(event) => {
            const valor = event.target.value;
            setStockMinimo(valor);
            if (valor !== '' && Number(stockCritico) > Number(valor)) setStockCritico(valor);
            if (valor !== '' && Number(stockAgotado) > Number(valor)) setStockAgotado(valor);
          }} required /><small>unidades por variante</small></span>
        </label>
        <label className="camiseta-form-field">
          <span>Aviso crítico</span>
          <span className="camiseta-threshold-input"><input type="number" min="0" max="1000" step="1" value={stockCritico} onChange={(event) => {
            const valor = event.target.value;
            setStockCritico(valor);
            if (valor !== '' && Number(stockMinimo) < Number(valor)) setStockMinimo(valor);
            if (valor !== '' && Number(stockAgotado) > Number(valor)) setStockAgotado(valor);
          }} required /><small>unidades por variante</small></span>
        </label>
        <label className="camiseta-form-field">
          <span>Aviso urgente</span>
          <span className="camiseta-threshold-input"><input type="number" min="0" max="1000" step="1" value={stockAgotado} onChange={(event) => {
            const valor = event.target.value;
            setStockAgotado(valor);
            if (valor !== '' && Number(stockCritico) < Number(valor)) setStockCritico(valor);
            if (valor !== '' && Number(stockMinimo) < Number(valor)) setStockMinimo(valor);
          }} required /><small>unidades por variante</small></span>
        </label>
        {initialData && <label className="camiseta-form-field">
          <span>Motivo del ajuste de stock <small>(opcional)</small></span>
          <input value={motivoAjusteStock} onChange={(event) => setMotivoAjusteStock(event.target.value)} maxLength="200" placeholder="Ej.: Conteo físico del depósito" />
        </label>}
        {(!requiereTalle || !gestionarStockPorTalle) && <label className="camiseta-form-field">
          <span>{requiereTalle && initialData ? 'Stock total actual (sin desglose)' : 'Stock total'}</span>
          <input type="number" min="0" step="1" value={stock} onChange={(event) => setStock(event.target.value)} placeholder="0" required />
        </label>}
      </div>

      <fieldset className="camiseta-size-fieldset">
        <legend>Talles o variantes</legend>
        <label className={`camiseta-novedad-option ${!requiereTalle ? 'seleccionado' : ''}`}>
          <input type="checkbox" checked={!requiereTalle} onChange={(event) => {
            const requiere = !event.target.checked;
            setRequiereTalle(requiere);
            if (!requiere) {
              setTalles([]);
              setColores([]);
            }
          }} />
          <span>Este producto no requiere talle ni variante</span>
        </label>
        {requiereTalle && <>
          <div className="camiseta-size-options">
            {opcionesTalles.map((talle) => (
              <label className={`camiseta-size-option ${talles.includes(talle) ? 'seleccionado' : ''}`} key={talle}>
                <input type="checkbox" checked={talles.includes(talle)} onChange={() => alternarTalle(talle)} />
                <span>{talle}</span>
              </label>
            ))}
          </div>
          <div className="camiseta-size-custom">
            <input value={nuevoTalle} onChange={(event) => setNuevoTalle(event.target.value)} maxLength="24" placeholder="Agregar talle o variante" aria-label="Agregar talle o variante" />
            <button type="button" onClick={agregarTallePersonalizado} disabled={!nuevoTalle.trim()}>Agregar</button>
          </div>
          <div className="camiseta-color-editor">
            <strong>Colores disponibles <small>(opcional)</small></strong>
            {colores.length > 0 && <div className="camiseta-color-chips">
              {colores.map((color) => <span className="camiseta-color-chip" key={color}>{color}<button type="button" aria-label={`Quitar color ${color}`} onClick={() => setColores((actuales) => actuales.filter((opcion) => opcion !== color))}>×</button></span>)}
            </div>}
            <div className="camiseta-size-custom">
              <input value={nuevoColor} onChange={(event) => setNuevoColor(event.target.value)} maxLength="40" placeholder="Agregar color (ej.: Negro)" aria-label="Agregar color" onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); agregarColor(); } }} />
              <button type="button" onClick={agregarColor} disabled={!nuevoColor.trim()}>Agregar color</button>
            </div>
          </div>
          <label className={`camiseta-novedad-option ${gestionarStockPorTalle ? 'seleccionado' : ''}`}>
            <input type="checkbox" checked={gestionarStockPorTalle} disabled={colores.length > 0} onChange={(event) => setGestionarStockPorTalle(event.target.checked)} />
            <span>Controlar stock por talle{colores.length > 0 ? ' y color' : ' o variante'}</span>
          </label>
          {gestionarStockPorTalle ? (
            <div className="camiseta-stock-sizes">
              <strong>Stock y SKU por combinación</strong>
              {variantesParaStock.map(({ talle, color, clave }) => (
                <div className="camiseta-stock-variant-row" key={clave}>
                  <b>{talle}{color ? ` · ${color}` : ' · Color único'}</b>
                  <label>SKU<input value={skuPorVariante[clave] || skuAutomatico(talle, color)} onChange={(event) => setSkuPorVariante((actual) => ({ ...actual, [clave]: event.target.value.toUpperCase() }))} maxLength="80" aria-label={`SKU para talle ${talle}${color ? `, color ${color}` : ''}`} required /></label>
                  <label>Unidades<input type="number" min="0" step="1" value={stockPorTalle[clave] ?? ''} onChange={(event) => setStockPorTalle((actual) => ({ ...actual, [clave]: event.target.value }))} aria-label={`Stock de talle ${talle}${color ? `, color ${color}` : ''}`} required /></label>
                </div>
              ))}
              {initialData && !(initialData.stockPorTalle || []).length && <small>Este producto tenía {initialData.stock || 0} unidades sin separar. Asigná el stock y un SKU a cada combinación antes de guardar.</small>}
              <span>Total: {variantesParaStock.reduce((total, variante) => total + (Number(stockPorTalle[variante.clave]) || 0), 0)} unidades</span>
            </div>
          ) : initialData && !(initialData.stockPorTalle || []).length ? (
            <small className="camiseta-stock-legacy-note">El stock existente sigue como total y todavía no está separado por talle.</small>
          ) : null}
        </>}
      </fieldset>

      <fieldset className="camiseta-collection-fieldset">
        <legend>Organización de la colección</legend>
        <label className={`camiseta-novedad-option ${novedad ? 'seleccionado' : ''}`}>
          <input type="checkbox" checked={novedad} onChange={(event) => setNovedad(event.target.checked)} />
          <span>Destacar como novedad</span>
        </label>
        <div className="camiseta-category-options" aria-label="Etiquetas del producto">
          {categoriasColeccion.map((categoria) => (
            <label className={`camiseta-size-option ${categorias.includes(categoria) ? 'seleccionado' : ''}`} key={categoria}>
              <input type="checkbox" checked={categorias.includes(categoria)} onChange={() => alternarCategoria(categoria)} />
              <span>{NOMBRES_CATEGORIA_CAMISETA[categoria] || categoria}</span>
            </label>
          ))}
        </div>
        <div className="camiseta-catalog-option-add">
          <input value={nuevaCategoriaColeccion} onChange={(event) => setNuevaCategoriaColeccion(event.target.value)} maxLength="80" placeholder="Agregar opción (ej.: Edición jugador)" aria-label="Nueva opción de colección" />
          <button type="button" onClick={agregarOpcionColeccion} disabled={!nuevaCategoriaColeccion.trim()}>Agregar opción</button>
        </div>
        <label className="camiseta-form-field camiseta-season-field">
          <span>Temporada <small>(opcional)</small></span>
          <select value={temporada} onChange={(event) => setTemporada(event.target.value)}>
            <option value="">Sin temporada</option>
            {temporadas.map((opcion) => <option key={opcion} value={opcion}>{opcion}</option>)}
          </select>
        </label>
        <div className="camiseta-catalog-option-add">
          <input value={nuevaTemporada} onChange={(event) => setNuevaTemporada(event.target.value)} maxLength="32" placeholder="Nueva temporada (ej.: 2026/27)" aria-label="Nueva temporada" />
          <button type="button" onClick={agregarTemporada} disabled={!nuevaTemporada.trim()}>Agregar temporada</button>
        </div>
      </fieldset>

      <label className="camiseta-form-field camiseta-description-field">
        <span>Descripción e información</span>
        <textarea value={descripcion} onChange={(event) => setDescripcion(event.target.value)} maxLength="1200" rows="3" placeholder="Contá detalles del modelo, temporada, tela o características especiales." />
      </label>

      <section className="camiseta-images-field" aria-labelledby="camiseta-images-title">
        <div className="camiseta-images-heading">
          <div>
            <h5 id="camiseta-images-title">Fotos del producto</h5>
            <p>JPG, PNG o WebP · hasta 8 fotos · elegí cuál será la portada</p>
          </div>
          <label className="camiseta-upload-button">
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={cambiarArchivos} />
            <span aria-hidden="true">＋</span> Agregar fotos
          </label>
        </div>
        <div className="camiseta-image-previews">
          {imagenesExistentes.map((imagen) => (
            <div className="camiseta-image-preview" key={`existente:${imagen}`}>
              <img src={imagen} alt="Foto del producto" />
              <button type="button" className={`camiseta-cover-button ${portada === `existente:${imagen}` ? 'activa' : ''}`} onClick={() => setPortada(`existente:${imagen}`)}>
                {portada === `existente:${imagen}` ? 'Portada' : 'Usar de portada'}
              </button>
              <button type="button" className="camiseta-remove-image" aria-label="Quitar foto" onClick={() => quitarImagenExistente(imagen)}>×</button>
            </div>
          ))}
          {previews.map((preview, indice) => (
            <div className="camiseta-image-preview" key={`nueva:${preview}`}>
              <img src={preview} alt={`Nueva foto ${indice + 1} del producto`} />
              <button type="button" className={`camiseta-cover-button ${portada === `nueva:${indice}` ? 'activa' : ''}`} onClick={() => setPortada(`nueva:${indice}`)}>
                {portada === `nueva:${indice}` ? 'Portada' : 'Usar de portada'}
              </button>
              <button type="button" className="camiseta-remove-image" aria-label="Quitar foto" onClick={() => quitarArchivo(indice)}>×</button>
            </div>
          ))}
          {cantidadImagenes === 0 && <p className="camiseta-images-empty">Todavía no agregaste fotos.</p>}
        </div>
      </section>

      <div className="camiseta-form-actions">
        {onCancelar && <button type="button" className="camiseta-cancel-button" onClick={onCancelar} disabled={guardando}>Cancelar</button>}
        <button type="submit" className="btn-add-product" disabled={guardando}>
          {guardando ? 'Guardando…' : textoBoton}
        </button>
      </div>
    </form>
  );
}
