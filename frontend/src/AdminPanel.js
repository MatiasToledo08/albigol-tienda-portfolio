import API_URL from './config';
import React, { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import CountUp from "react-countup";
import AdminCupones from "./AdminCupones";
import { confirmarConToast } from './notificaciones';
import CamisetaForm from './CamisetaForm';
import ConfiguracionTarifasEnvio from './ConfiguracionTarifasEnvio';
import AdminProveedores from './AdminProveedores';
import AdminPostventa from './AdminPostventa';
import ImagenAmpliable from './ImagenAmpliable';
import { obtenerConfiguracion3DPedido } from './configuracion3DPedido';

const ETIQUETAS_MOVIMIENTO = {
  apertura: 'Alta inicial',
  reposicion: 'Reposición',
  ajuste: 'Ajuste manual',
  venta: 'Venta',
};

function claveVarianteStock(talle, color = '') {
  return `${String(talle || '').trim().toUpperCase()}\u0000${String(color || '').trim().toLocaleLowerCase('es')}`;
}

function variantesInventario(producto) {
  const talles = producto.talles || [];
  const colores = [...new Map([...(producto.colores || []), ...(producto.stockPorTalle || []).map((fila) => fila.color).filter(Boolean)]
    .map((color) => [color.toLocaleLowerCase('es'), color])).values()];
  return talles.flatMap((talle) => (colores.length ? colores : ['']).map((color) => ({ talle, color, clave: claveVarianteStock(talle, color) })));
}

function skuAutomaticoInventario(producto, talle, color) {
  const slug = (valor) => String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 18) || 'UNICO';
  return `SKU-${String(producto._id || '').slice(-8).toUpperCase()}-${slug(color)}-${slug(talle)}`.slice(0, 80);
}

function alertasDeStock(productos) {
  return productos.flatMap((producto) => {
    const umbral = Number(producto.stockMinimo ?? 3);
    const critico = Number(producto.stockCritico ?? 1);
    const agotado = Number(producto.stockAgotado ?? 0);
    const construirAlerta = (stock, etiqueta, sku) => {
      if (stock === 0) return { producto, stock, umbral: agotado, sugerencia: Math.max(1, umbral * 2 - stock), etiqueta, nivel: 'agotado', sku };
      if (stock <= agotado) return { producto, stock, umbral: agotado, sugerencia: Math.max(1, umbral * 2 - stock), etiqueta, nivel: 'urgente', sku };
      if (stock <= critico) return { producto, stock, umbral: critico, sugerencia: Math.max(1, umbral * 2 - stock), etiqueta, nivel: 'critico', sku };
      if (stock <= umbral) return { producto, stock, umbral, sugerencia: Math.max(1, umbral * 2 - stock), etiqueta, nivel: 'preventivo', sku };
      return null;
    };
    const filas = Array.isArray(producto.stockPorTalle) ? producto.stockPorTalle : [];
    if (!filas.length) {
      const stock = Number(producto.stock || 0);
      const alerta = construirAlerta(stock, 'Stock general');
      return alerta ? [alerta] : [];
    }
    return filas.flatMap((fila) => {
      const stock = Number(fila.stock || 0);
      const alerta = construirAlerta(stock, [fila.talle, fila.color].filter(Boolean).join(' · ') || 'Variante', fila.sku);
      return alerta ? [alerta] : [];
    });
  });
}

function AdminStockCard({ producto, token, onGuardado }) {
  const talles = producto.talles || [];
  const variantes = variantesInventario(producto);
  const tieneDesglose = Boolean(producto.stockPorTalle?.length);
  const umbral = Number(producto.stockMinimo ?? 3);
  const nivelPara = (cantidad) => cantidad === 0 ? 'Agotado'
    : cantidad <= Number(producto.stockAgotado ?? 0) ? 'Urgente'
    : cantidad <= Number(producto.stockCritico ?? 1) ? 'Crítico'
      : cantidad <= umbral ? 'Preventivo' : '';
  const [modoMovimiento, setModoMovimiento] = useState('ajuste');
  const [motivoMovimiento, setMotivoMovimiento] = useState('');
  const [stock, setStock] = useState(String(producto.stock ?? 0));
  const [stockAReponer, setStockAReponer] = useState('0');
  const [stockPorTalle, setStockPorTalle] = useState(() => Object.fromEntries(variantes.map(({ talle, color, clave }) => {
    const fila = producto.stockPorTalle?.find((item) => claveVarianteStock(item.talle, item.color) === clave);
    return [clave, fila ? String(fila.stock) : ''];
  })));
  const [skuPorVariante, setSkuPorVariante] = useState(() => Object.fromEntries(variantes.map(({ talle, color, clave }) => {
    const fila = producto.stockPorTalle?.find((item) => claveVarianteStock(item.talle, item.color) === clave);
    return [clave, fila?.sku || ''];
  })));
  const [stockAReponerPorVariante, setStockAReponerPorVariante] = useState(() => Object.fromEntries(variantes.map(({ clave }) => [clave, '0'])));
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    setStock(String(producto.stock ?? 0));
    setStockAReponer('0');
    setModoMovimiento('ajuste');
    setMotivoMovimiento('');
    setStockPorTalle(Object.fromEntries(variantesInventario(producto).map(({ talle, color, clave }) => {
      const fila = producto.stockPorTalle?.find((item) => claveVarianteStock(item.talle, item.color) === clave);
      return [clave, fila ? String(fila.stock) : ''];
    })));
    setSkuPorVariante(Object.fromEntries(variantesInventario(producto).map(({ talle, color, clave }) => {
      const fila = producto.stockPorTalle?.find((item) => claveVarianteStock(item.talle, item.color) === clave);
      return [clave, fila?.sku || ''];
    })));
    setStockAReponerPorVariante(Object.fromEntries(variantesInventario(producto).map(({ clave }) => [clave, '0'])));
  }, [producto]);

  const guardarStock = async () => {
    if (!motivoMovimiento.trim() || motivoMovimiento.trim().length > 200) {
      toast.error('Ingresá el motivo del movimiento (hasta 200 caracteres).');
      return;
    }
    let body;
    if (talles.length) {
      const cantidades = modoMovimiento === 'reposicion' ? stockAReponerPorVariante : stockPorTalle;
      if (variantes.some(({ clave }) => cantidades[clave] === '' || !Number.isInteger(Number(cantidades[clave])) || Number(cantidades[clave]) < 0)) {
        toast.error('Ingresá una cantidad entera igual o mayor que cero para cada combinación.');
        return;
      }
      if (modoMovimiento === 'reposicion' && !variantes.some(({ clave }) => Number(cantidades[clave]) > 0)) {
        toast.error('Ingresá al menos una unidad para registrar la reposición.');
        return;
      }
      const filas = variantes.map(({ talle, color, clave }) => ({
        talle,
        color,
        sku: (skuPorVariante[clave] || skuAutomaticoInventario(producto, talle, color)).trim(),
        stock: Number(cantidades[clave]),
      }));
      const skus = filas.map((fila) => fila.sku.toLocaleLowerCase('es'));
      if (filas.some((fila) => !fila.sku || fila.sku.length > 80) || new Set(skus).size !== skus.length) {
        toast.error('Cada combinación necesita un SKU único de hasta 80 caracteres.');
        return;
      }
      body = { stockPorTalle: filas, tipoMovimiento: modoMovimiento, motivo: motivoMovimiento.trim() };
    } else {
      const cantidad = modoMovimiento === 'reposicion' ? stockAReponer : stock;
      if (!Number.isInteger(Number(cantidad)) || Number(cantidad) < 0) {
        toast.error('La cantidad debe ser un entero igual o mayor que cero.');
        return;
      }
      if (modoMovimiento === 'reposicion' && Number(cantidad) < 1) {
        toast.error('Ingresá al menos una unidad para registrar la reposición.');
        return;
      }
      body = { stock: Number(cantidad), tipoMovimiento: modoMovimiento, motivo: motivoMovimiento.trim() };
    }

    setGuardando(true);
    try {
      const respuesta = await fetch(`${API_URL}/camisetas/${producto._id}/stock`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const resultado = await respuesta.json();
      if (!respuesta.ok) throw new Error(resultado.mensaje || 'No se pudo guardar el stock.');
      toast.success(modoMovimiento === 'reposicion' ? 'Reposición registrada.' : 'Ajuste de stock guardado.');
      onGuardado(resultado);
    } catch (error) {
      toast.error(error.message || 'No se pudo guardar el stock.');
    } finally {
      setGuardando(false);
    }
  };

  const totalVariantes = variantes.reduce((total, variante) => {
    const actual = Number(producto.stockPorTalle?.find((fila) => claveVarianteStock(fila.talle, fila.color) === variante.clave)?.stock || 0);
    const cantidad = modoMovimiento === 'reposicion'
      ? actual + (Number(stockAReponerPorVariante[variante.clave]) || 0)
      : (Number(stockPorTalle[variante.clave]) || 0);
    return total + cantidad;
  }, 0);
  return (
    <article className="admin-stock-card" id={`stock-producto-${producto._id}`}>
      <div className="admin-stock-product">
        <img src={producto.imagen || producto.imagenes?.[0] || '/logo.png'} alt="" />
        <div>
          <strong>{producto.nombre}</strong>
          <span>{[
            producto.marca && `Marca: ${producto.marca}`,
            producto.equipo && `Equipo: ${producto.equipo}`,
            producto.categoriaProducto,
          ].filter(Boolean).join(' · ')}</span>
          <small>Stock total: {talles.length ? (tieneDesglose ? totalVariantes : producto.stock || 0) : (modoMovimiento === 'reposicion' ? Number(producto.stock || 0) + (Number(stockAReponer) || 0) : stock)} unidades · Alertas: {umbral} / {producto.stockCritico ?? 1} / {producto.stockAgotado ?? 0}</small>
        </div>
      </div>
      <div className="admin-stock-movement-controls">
        <label>Tipo de movimiento
          <select value={modoMovimiento} onChange={(event) => {
            const modo = event.target.value;
            setModoMovimiento(modo);
            if (modo === 'reposicion' && !motivoMovimiento.trim()) setMotivoMovimiento('Reposición de mercadería');
            if (modo === 'ajuste' && motivoMovimiento === 'Reposición de mercadería') setMotivoMovimiento('');
          }}>
            <option value="ajuste">Ajuste manual · fijar stock final</option>
            <option value="reposicion" disabled={talles.length > 0 && !tieneDesglose}>Reposición · sumar unidades{talles.length > 0 && !tieneDesglose ? ' (primero distribuí el stock)' : ''}</option>
          </select>
        </label>
        <label>Motivo
          <input value={motivoMovimiento} onChange={(event) => setMotivoMovimiento(event.target.value)} maxLength="200" placeholder={modoMovimiento === 'reposicion' ? 'Ej.: Compra a proveedor' : 'Ej.: Conteo físico del depósito'} />
        </label>
      </div>
      {talles.length ? (
        <>
          {!tieneDesglose && <p className="admin-stock-legacy">Stock existente sin desglose: {producto.stock || 0}. Completá cantidad y SKU para cada variante.</p>}
          <div className="admin-stock-variants">
            {variantes.map(({ talle, color, clave }) => {
              const stockActual = Number(producto.stockPorTalle?.find((fila) => claveVarianteStock(fila.talle, fila.color) === clave)?.stock || 0);
              const cantidad = modoMovimiento === 'reposicion'
                ? stockActual + (Number(stockAReponerPorVariante[clave]) || 0)
                : Number(stockPorTalle[clave] || 0);
      const alerta = Boolean(nivelPara(cantidad));
              return (
                <div className={`admin-stock-variant ${alerta ? 'bajo' : ''}`} key={clave}>
                  <strong>{talle}{color ? ` · ${color}` : ' · Color único'}</strong>
                  {alerta && <small className={`admin-stock-low-label ${nivelPara(cantidad).toLocaleLowerCase('es')}`}>{nivelPara(cantidad)}</small>}
                  <label>SKU<input value={skuPorVariante[clave] || skuAutomaticoInventario(producto, talle, color)} onChange={(event) => setSkuPorVariante((actual) => ({ ...actual, [clave]: event.target.value.toUpperCase() }))} maxLength="80" aria-label={`SKU de ${producto.nombre}, talle ${talle}${color ? `, color ${color}` : ''}`} /></label>
                  {modoMovimiento === 'reposicion' && <small className="admin-stock-current">Stock actual: {stockActual}</small>}
                  <label>{modoMovimiento === 'reposicion' ? 'Unidades a reponer' : 'Nuevo stock'}<input type="number" min="0" step="1" value={modoMovimiento === 'reposicion' ? (stockAReponerPorVariante[clave] ?? '0') : (stockPorTalle[clave] ?? '')} onChange={(event) => {
                    const valor = event.target.value;
                    if (modoMovimiento === 'reposicion') setStockAReponerPorVariante((actual) => ({ ...actual, [clave]: valor }));
                    else setStockPorTalle((actual) => ({ ...actual, [clave]: valor }));
                  }} aria-label={`${modoMovimiento === 'reposicion' ? 'Unidades a reponer' : 'Nuevo stock'} de ${producto.nombre}, talle ${talle}${color ? `, color ${color}` : ''}`} /></label>
                </div>
              );
            })}
          </div>
          <p className="admin-stock-total">Suma por variante: <strong>{totalVariantes}</strong></p>
        </>
      ) : (
        <label className="admin-stock-global">
          <span>{modoMovimiento === 'reposicion' ? `Unidades actuales: ${producto.stock || 0} · A reponer` : 'Nuevo stock'}</span>
          <input type="number" min="0" step="1" value={modoMovimiento === 'reposicion' ? stockAReponer : stock} onChange={(event) => modoMovimiento === 'reposicion' ? setStockAReponer(event.target.value) : setStock(event.target.value)} aria-label={`${modoMovimiento === 'reposicion' ? 'Unidades a reponer' : 'Nuevo stock'} de ${producto.nombre}`} />
        </label>
      )}
      <button type="button" onClick={guardarStock} disabled={guardando}>{guardando ? 'Guardando…' : modoMovimiento === 'reposicion' ? 'Registrar reposición' : 'Guardar ajuste'}</button>
    </article>
  );
}

function AdminPreciosPersonalizacion({ token }) {
  const camposPrecio = [
    ['camiseta', 'Camiseta personalizada', 'Base de cada unidad del pedido.'],
    ['patrocinadores', 'Patrocinadores', 'Adicional por incluir patrocinadores en la camiseta.'],
    ['escudo', 'Escudo de camiseta', 'Adicional si el diseño incluye escudo.'],
    ['numeroFrente', 'Número en el frente', 'Adicional por estampar número en el pecho.'],
    ['nombreEspalda', 'Nombre en la espalda', 'Adicional por estampar nombre.'],
    ['numeroEspalda', 'Número en la espalda', 'Adicional por estampar número en la espalda.'],
    ['pantalones', 'Pantalón personalizado', 'Precio unitario de cada pantalón diseñado.'],
    ['medias', 'Medias personalizadas', 'Precio unitario de cada par de medias diseñado.'],
  ];
  const [precios, setPrecios] = useState({ camiseta: 18000, patrocinadores: 2000, escudo: 0, numeroFrente: 0, nombreEspalda: 0, numeroEspalda: 0, pantalones: 0, medias: 0 });
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let vigente = true;
    fetch(`${API_URL}/personalizacion/precios`)
      .then((respuesta) => respuesta.ok ? respuesta.json() : null)
      .then((datos) => {
        if (vigente && datos) setPrecios((actuales) => Object.fromEntries(Object.keys(actuales).map((clave) => [clave, Number(datos[clave] ?? actuales[clave]) || 0])));
      })
      .catch(() => toast.error('No se pudieron cargar los precios de personalización.'))
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, []);

  const guardar = async (evento) => {
    evento.preventDefault();
    setGuardando(true);
    try {
      const respuesta = await fetch(`${API_URL}/personalizacion/precios`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(Object.entries(precios).map(([clave, valor]) => [clave, Number(valor)]))),
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) throw new Error(datos.mensaje || 'No se pudieron guardar los precios.');
      toast.success('Precios de personalización guardados.');
    } catch (error) {
      toast.error(error.message || 'No se pudieron guardar los precios.');
    } finally {
      setGuardando(false);
    }
  };

  return <section className="admin-section admin-custom-prices">
    <div className="admin-custom-prices-heading"><div><span className="admin-custom-prices-kicker">PERSONALIZADOR</span><h3>🎨 Precios de personalización</h3><p>Definí el valor de la camiseta y de cada adicional. Los cambios se aplican a los nuevos pedidos.</p></div></div>
    {cargando ? <p role="status">Cargando precios…</p> : <form onSubmit={guardar}>
      <div className="admin-custom-prices-grid">{camposPrecio.map(([clave, titulo, ayuda]) => <label key={clave}><span>{titulo}</span><small>{ayuda}</small><div className="admin-custom-price-input"><span>$</span><input type="number" min="0" step="0.01" value={precios[clave]} onChange={(evento) => setPrecios((actual) => ({ ...actual, [clave]: evento.target.value }))} required /></div></label>)}</div>
      <div className="admin-custom-prices-footer"><small>Un adicional con precio $0 no suma recargo. Los descuentos por cantidad se mantienen para pedidos de equipo.</small><button type="submit" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar precios'}</button></div>
    </form>}
  </section>;
}

function AdminPanel({ recargar, token = localStorage.getItem("token") }) {
  // pestaña activa
  const [vista, setVista] = useState("camisetas");

  //CAMISETAS
  const [camisetas, setCamisetas] = useState([]);
  const [movimientosStock, setMovimientosStock] = useState([]);
  const [cargandoMovimientos, setCargandoMovimientos] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const cargarCamisetas = async () => {
    try {
      const { data } = await axios.get(`${API_URL}/camisetas`);
      setCamisetas(data);
    } catch (err) {
      toast.error("Error al cargar productos");
    }
  };

  const cargarMovimientosStock = async () => {
    setCargandoMovimientos(true);
    try {
      const { data } = await axios.get(`${API_URL}/stock/movimientos?limite=100`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setMovimientosStock(Array.isArray(data) ? data : []);
    } catch {
      toast.error('No se pudo cargar el historial de stock.');
    } finally {
      setCargandoMovimientos(false);
    }
  };

  const actualizarPanelStock = async () => {
    await Promise.all([cargarCamisetas(), cargarMovimientosStock()]);
  };

  const empezarEdicion = (cam) => {
    setEditandoId(cam._id);
  };

  const cancelarEdicion = () => {
    setEditandoId(null);
  };

  const guardarCambios = async (datos) => {
    const camisetaId = editandoId;
    try {
      const respuesta = await fetch(`${API_URL}/camisetas/${camisetaId}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
        body: datos,
      });
      const resultado = await respuesta.json();
      if (!respuesta.ok) throw new Error(resultado.mensaje || 'No se pudo actualizar el producto.');
      toast.success("Producto actualizado");
      cancelarEdicion();
      cargarCamisetas();
      if (typeof recargar === "function") recargar();
      return true;
    } catch (err) {
      toast.error(err.message || "No se pudo actualizar el producto.");
      return false;
    }
  };

  const eliminarCamiseta = async (id) => {
    if (!await confirmarConToast("¿Querés eliminar este producto?")) return;
    try {
      await axios.delete(`${API_URL}/camisetas/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Producto eliminado");
      cargarCamisetas();
      if (typeof recargar === "function") recargar();
    } catch {
      toast.error("Error al eliminar");
    }
  };

  //ÓRDENES
  const [ordenes, setOrdenes] = useState([]);
  const [filtrosReporte, setFiltrosReporte] = useState({ mes: '', desde: '', hasta: '', usuario: '', producto: '' });

  const cargarOrdenes = async () => {
    try {
      const { data } = await axios.get(`${API_URL}/ordenes-admin`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setOrdenes(data);
    } catch {
      toast.error("Error al cargar órdenes");
    }
  };

  //USUARIOS
  const [usuarios, setUsuarios] = useState([]);
  const [busquedaUsuarios, setBusquedaUsuarios] = useState('');
  const usuariosFiltrados = usuarios.filter((usuario) => `${usuario.nombre || ''} ${usuario.email || ''} ${usuario.rol || ''}`
    .toLocaleLowerCase('es').includes(busquedaUsuarios.trim().toLocaleLowerCase('es')));

  const cargarUsuarios = async () => {
    try {
      const { data } = await axios.get(`${API_URL}/usuarios-admin`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setUsuarios(data);
    } catch {
      toast.error("Error al cargar usuarios");
    }
  };

  const cambiarRol = async (id, nuevoRol) => {
    const usuario = usuarios.find((item) => item._id === id);
    const nombreRol = nuevoRol === 'admin' ? 'Administrador' : 'Usuario';
    if (!await confirmarConToast(`¿Estás seguro de que querés cambiar el rol de ${usuario?.nombre || 'este usuario'} a ${nombreRol}?`)) {
      cargarUsuarios();
      return;
    }
    try {
      await axios.put(
        `${API_URL}/usuarios/${id}/rol`,
        { rol: nuevoRol },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success("Rol actualizado");
      cargarUsuarios();
    } catch {
      toast.error("Error al cambiar rol");
    }
  };

  const eliminarUsuario = async (id) => {
    if (!await confirmarConToast("¿Querés eliminar este usuario?")) return;
    try {
      await axios.delete(`${API_URL}/usuarios/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Usuario eliminado");
      cargarUsuarios();
    } catch {
      toast.error("Error al eliminar usuario");
    }
  };

  // cargar según pestaña
  useEffect(() => {
    if (vista === "camisetas") cargarCamisetas();
    if (vista === "stock") actualizarPanelStock();
    if (vista === "ordenes") cargarOrdenes();
    if (vista === "usuarios") cargarUsuarios();
  }, [vista]);

  useEffect(() => {
    const actualizarOrdenes = () => cargarOrdenes();
    window.addEventListener('ordenesAdminActualizadas', actualizarOrdenes);
    return () => window.removeEventListener('ordenesAdminActualizadas', actualizarOrdenes);
  }, []);

  useEffect(() => {
  cargarCamisetas();
  cargarOrdenes();
  cargarUsuarios();
}, []);

//MÉTRICAS DEL DASHBOARD
const esVentaPagada = (orden) => orden.paymentStatus === 'approved' || (Boolean(orden.paymentId) && orden.paymentStatus !== 'refunded');
const ordenesPagadas = ordenes.filter(esVentaPagada);
const claveProductoOrden = (producto) => String(producto.camiseta?._id || producto.nombreProducto || producto.camiseta?.nombre || 'Producto');
const opcionesProductosReporte = [...new Map(ordenesPagadas.flatMap((orden) => (orden.productos || []).map((producto) => [
  claveProductoOrden(producto), producto.nombreProducto || producto.camiseta?.nombre || 'Producto',
])).map(([id, nombre]) => [id, { id, nombre }])).values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
const opcionesUsuariosReporte = [...new Map(ordenesPagadas.filter((orden) => orden.usuario?._id).map((orden) => [String(orden.usuario._id), orden.usuario])).values()];
const fechaLocalReporte = (valor) => {
  const fecha = new Date(valor);
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
};
const ordenesFiltradasReporte = ordenesPagadas.filter((orden) => {
  const fecha = fechaLocalReporte(orden.fecha);
  if (filtrosReporte.mes && fecha.slice(0, 7) !== filtrosReporte.mes) return false;
  if (filtrosReporte.desde && fecha < filtrosReporte.desde) return false;
  if (filtrosReporte.hasta && fecha > filtrosReporte.hasta) return false;
  if (filtrosReporte.usuario && String(orden.usuario?._id || '') !== filtrosReporte.usuario) return false;
  if (filtrosReporte.producto && !(orden.productos || []).some((producto) => claveProductoOrden(producto) === filtrosReporte.producto)) return false;
  return true;
});
const totalVentas = ordenesPagadas.reduce((acc, o) => acc + (o.total || 0), 0);
const totalOrdenes = ordenesPagadas.length;
const totalUsuarios = usuarios.length;
const totalProductos = camisetas.length;
const alertasInventario = alertasDeStock(camisetas);


const ventasPorMes = React.useMemo(() => {
  const meses = [
    "Ene", "Feb", "Mar", "Abr", "May", "Jun",
    "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"
  ];

  const totales = new Array(12).fill(0);

  ordenesPagadas.forEach((o) => {
    if (!o.fecha || !o.total) return;
    const fecha = new Date(o.fecha);
    if (fecha.getFullYear() !== new Date().getFullYear()) return;
    const mes = fecha.getMonth();
    totales[mes] += o.total;
  });

  return meses.map((mes, i) => ({
    mes,
    total: totales[i],
  }));
}, [ordenes]);


const exportarPDF = (ventas) => {
  if (!ventas.length) {
    toast.error('No hay ventas que coincidan con estos filtros.');
    return;
  }
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('Reporte de ventas · ALBIGOL', 14, 16);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const filtrosActivos = [
    filtrosReporte.mes && `Mes: ${filtrosReporte.mes}`,
    filtrosReporte.desde && `Desde: ${filtrosReporte.desde}`,
    filtrosReporte.hasta && `Hasta: ${filtrosReporte.hasta}`,
    filtrosReporte.usuario && `Usuario: ${usuarios.find((u) => u._id === filtrosReporte.usuario)?.nombre || ''}`,
    filtrosReporte.producto && `Producto: ${opcionesProductosReporte.find((p) => p.id === filtrosReporte.producto)?.nombre || ''}`,
  ].filter(Boolean).join(' · ') || 'Todas las ventas pagadas';
  doc.text(`Generado: ${new Date().toLocaleString('es-AR')} · ${filtrosActivos}`, 14, 23, { maxWidth: 265 });
  const filas = ventas.map((orden, indice) => {
    const productos = (orden.productos || []).map((producto) => {
      const nombre = producto.nombreProducto || producto.camiseta?.nombre || 'Producto';
      const variante = [producto.talle, producto.color].filter(Boolean).join(' / ');
      const jugadores = (producto.detallesCustom || []).map((jugador) => `${jugador.nombre || 'Sin nombre'} #${jugador.numero || '—'} (${jugador.talle || '—'})`).join(', ');
      return `${nombre} ×${producto.cantidad || 1}${variante ? ` · ${variante}` : ''}${jugadores ? ` · Plantel: ${jugadores}` : ''}`;
    }).join('\n');
    return [indice + 1, orden.nombrePedido || '—', orden.usuario?.nombre || '—', orden.usuario?.email || '—', fechaLocalReporte(orden.fecha), productos || '—', `$${Number(orden.costoEnvio || 0).toLocaleString('es-AR')}`, orden.estado || '—', `$${Number(orden.total || 0).toLocaleString('es-AR')}`];
  });
  autoTable(doc, {
    head: [['#', 'Pedido', 'Usuario', 'Correo', 'Fecha', 'Detalle de productos', 'Envío', 'Estado', 'Total']],
    body: filas,
    startY: 30,
    theme: 'striped',
    styles: { fontSize: 7.5, cellPadding: 2.2, overflow: 'linebreak', valign: 'top' },
    columnStyles: { 0: { cellWidth: 9 }, 1: { cellWidth: 27 }, 2: { cellWidth: 25 }, 3: { cellWidth: 39 }, 4: { cellWidth: 20 }, 5: { cellWidth: 84 }, 6: { cellWidth: 20 }, 7: { cellWidth: 18 }, 8: { cellWidth: 23 } },
    headStyles: { fillColor: [18, 89, 128] },
    didDrawPage: () => {
      doc.setFontSize(8);
      doc.text(`ALBIGOL · ${doc.internal.getNumberOfPages()}`, doc.internal.pageSize.getWidth() - 14, doc.internal.pageSize.getHeight() - 7, { align: 'right' });
    },
  });
  const total = ventas.reduce((suma, orden) => suma + Number(orden.total || 0), 0);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(`Órdenes: ${ventas.length} · Total vendido: $${total.toLocaleString('es-AR')}`, 14, doc.lastAutoTable.finalY + 9);
  doc.save(`reporte_ventas_${new Date().toISOString().slice(0, 10)}.pdf`);
  toast.success('Reporte PDF descargado.');
};

const actualizarEstadoOrden = async (id, nuevoEstado) => {
  const ordenActual = ordenes.find((item) => item._id === id);
  const estadoActual = ordenActual?.estado || 'Pendiente';
  if (estadoActual === nuevoEstado) return;
  const confirmar = await confirmarConToast(
    `¿Confirmás cambiar el pedido #${String(id).slice(-8).toUpperCase()} de “${estadoActual}” a “${nuevoEstado}”? El cliente recibirá una notificación.`,
    'Confirmar cambio'
  );
  if (!confirmar) {
    await cargarOrdenes();
    return;
  }
  try {
    const token = localStorage.getItem("token");

    const { data } = await axios.put(
      `${API_URL}/ordenes/${id}`,
      { estado: nuevoEstado },
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (data.mensaje?.startsWith('El pedido ya tenía')) toast.info(data.mensaje);
    else if (data.correoEnviado) toast.success(`Estado actualizado a "${nuevoEstado}". Se envió el correo al cliente.`);
    else toast.warning(data.mensaje || `Estado actualizado a "${nuevoEstado}". No se pudo enviar el correo.`);

    //Recargar lista de órdenes
    cargarOrdenes();
  } catch (error) {
    console.error("Error al actualizar estado:", error);
    toast.error("Error al actualizar el estado de la orden");
    cargarOrdenes();
  }
};

  return (
    <div className="admin-panel">
      <h2>⚙️ Panel de Administrador</h2>

      {/* === RESUMEN === */}
<div className="admin-resumen">
  <div className="resumen-card">
    <h4>🏅 Productos deportivos</h4>
    <p>{camisetas.length}</p>
  </div>
  <div className="resumen-card">
    <h4>👥 Usuarios</h4>
    <p>{usuarios.length}</p>
  </div>
  <div className="resumen-card">
    <h4>🧾 Órdenes</h4>
    <p>{ordenes.length}</p>
  </div>
  <div className="resumen-dashboard">
  <div className="card-resumen ventas">
    💰 <strong>Ventas pagadas:</strong> $
    <CountUp end={totalVentas} duration={1.5} separator="." />
  </div>

  <div className="card-resumen ordenes">
    📦 <strong>Órdenes:</strong> <CountUp end={totalOrdenes} duration={1.5} />
  </div>

  <div className="card-resumen usuarios">
    👥 <strong>Usuarios:</strong> <CountUp end={totalUsuarios} duration={1.5} />
  </div>

  <div className="card-resumen camisetas">
    🏅 <strong>Productos:</strong> <CountUp end={totalProductos} duration={1.5} />
  </div>
</div>
  <div className="resumen-card total-ventas">
    <h4>💰 Total Ventas</h4>
    <p>
      ${totalVentas.toLocaleString('es-AR')}
    </p>
  </div>
</div>

{/* === GRÁFICO DE VENTAS === */}
<div className="grafico-ventas">
  <h3>📊 Ventas por mes · {new Date().getFullYear()}</h3>
  <ResponsiveContainer width="100%" height={300}>
    <BarChart data={ventasPorMes}>
      <CartesianGrid strokeDasharray="3 3" stroke="#1f2a38" />
      <XAxis dataKey="mes" stroke="#87cefa" />
      <YAxis stroke="#87cefa" />
      <Tooltip
        contentStyle={{ backgroundColor: "#1f2a38", borderRadius: "8px", border: "1px solid #00bfff" }}
        labelStyle={{ color: "#87cefa" }}
      />
      <Bar dataKey="total" fill="#00bfff" radius={[6, 6, 0, 0]} />
    </BarChart>
  </ResponsiveContainer>
</div>

      <div className="admin-tabs">
        <button
          className={vista === "camisetas" ? "activo" : ""}
          onClick={() => setVista("camisetas")}
        >
          🏅 Productos
        </button>
        <button
          className={vista === "ordenes" ? "activo" : ""}
          onClick={() => setVista("ordenes")}
        >
          🧾 Órdenes
        </button>
        <button className={vista === "postventa" ? "activo" : ""} onClick={() => setVista("postventa")}>
          ↩️ Postventa
        </button>
        <button className={vista === "stock" ? "activo" : ""} onClick={() => setVista("stock")}>
          📊 Inventario {alertasInventario.length > 0 && <span className="admin-tab-alert-count">{alertasInventario.length}</span>}
        </button>
        <button className={vista === "proveedores" ? "activo" : ""} onClick={() => setVista("proveedores")}>🏭 Proveedores</button>
        <button className={vista === "personalizacion" ? "activo" : ""} onClick={() => setVista("personalizacion")}>🎨 Personalización</button>
        <button className={vista === "envios" ? "activo" : ""} onClick={() => setVista("envios")}>
          🚚 Envíos
        </button>
        <button
          className={vista === "usuarios" ? "activo" : ""}
          onClick={() => setVista("usuarios")}
        >
          👥 Usuarios
        </button>
        <button
  className={vista === "cupones" ? "activo" : ""}
  onClick={() => setVista("cupones")}
>
  🎟️ Cupones
</button>
      </div>

      {/* === PRODUCTOS === */}
      {vista === "camisetas" && (
        <div className="admin-section">
          <h3>📦 Catálogo de productos</h3>
          <div className="admin-lista">
            {camisetas.map((cam) => (
              <div key={cam._id} className={`admin-card ${editandoId === cam._id ? 'admin-card-editing' : ''}`}>
                {editandoId === cam._id ? (
                  <>
                    <CamisetaForm
                      key={cam._id}
                      initialData={cam}
                      onGuardar={guardarCambios}
                      onCancelar={cancelarEdicion}
                      textoBoton="Guardar cambios"
                    />
                  </>
                ) : (
                  <>
                    <img src={cam.imagen || cam.imagenes?.[0] || '/logo.png'} alt={cam.nombre} />
                    <div>
                      <strong>{cam.nombre}</strong>
                      <p>
                        <b>Categoría:</b> {cam.categoriaProducto || 'Camisetas de fútbol'}
                      </p>
                      {cam.marca && <p><b>Marca:</b> {cam.marca}</p>}
                      {cam.equipo && <p><b>Equipo:</b> {cam.equipo}</p>}
                      <p>
                        <b>Precio:</b> ${cam.precio}
                      </p>
                      <p>
                        <b>Stock:</b> {cam.stock}
                      </p>
                    </div>
                    <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
                      <button onClick={() => empezarEdicion(cam)}>✏️ Editar</button>
                      <button
                        onClick={() => eliminarCamiseta(cam._id)}
                        style={{ backgroundColor: "#dc3545" }}
                      >
                        🗑️ Eliminar
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {vista === "stock" && (
        <div className="admin-section">
          <h3>📊 Inventario por producto y variante</h3>
          <p className="admin-stock-intro">Controlá las unidades y el SKU de cada combinación. En reposición se suman unidades; en ajuste se fija el stock final. Cada producto admite tres niveles de aviso: preventivo, crítico y agotado.</p>
          <section className={`admin-stock-alerts ${alertasInventario.length ? 'tiene-alertas' : 'sin-alertas'}`} aria-live="polite">
            <div className="admin-stock-alerts-heading">
              <strong>{alertasInventario.length ? `⚠️ ${alertasInventario.length} alertas de stock` : '✓ Stock en buen nivel'}</strong>
              <span>Se muestra el nivel de mayor urgencia alcanzado por cada variante.</span>
            </div>
            {alertasInventario.length > 0 && <ul>
              {alertasInventario.map(({ producto, stock, umbral, sugerencia, etiqueta, sku, nivel }, indice) => (
                <li key={`${producto._id}-${etiqueta}-${indice}`}>
                  <div className="admin-stock-alert-info">
                    <strong>{producto.nombre} · {etiqueta}{sku ? ` · SKU ${sku}` : ''}</strong>
                    <span className={`admin-stock-alert-level ${nivel}`}>{nivel === 'agotado' ? 'Agotado' : nivel === 'urgente' ? 'Urgente' : nivel === 'critico' ? 'Crítico' : 'Preventivo'} · {stock} {stock === 1 ? 'unidad' : 'unidades'}</span>
                    <small>Sugerencia: reponer {sugerencia} {sugerencia === 1 ? 'unidad' : 'unidades'} para llegar a {Math.max(1, umbral * 2)}.</small>
                  </div>
                  <a href={`#stock-producto-${producto._id}`}>Ir al producto</a>
                </li>
              ))}
            </ul>}
          </section>
          <div className="admin-stock-list">
            {camisetas.map((producto) => (
              <AdminStockCard
                key={producto._id}
                producto={producto}
                token={token}
                onGuardado={(actualizado) => {
                  setCamisetas((actuales) => actuales.map((item) => item._id === actualizado._id ? actualizado : item));
                  cargarMovimientosStock();
                  if (typeof recargar === 'function') recargar();
                }}
              />
            ))}
            {!camisetas.length && <p>No hay productos para mostrar en el inventario.</p>}
          </div>
          <section className="admin-stock-history">
            <div className="admin-stock-history-heading">
              <div><h4>Historial de movimientos</h4><p>Últimos 100 ingresos, ajustes y ventas.</p></div>
              <button type="button" onClick={actualizarPanelStock} disabled={cargandoMovimientos}>{cargandoMovimientos ? 'Actualizando…' : 'Actualizar'}</button>
            </div>
            {cargandoMovimientos && !movimientosStock.length ? <p role="status">Cargando historial…</p> : movimientosStock.length ? (
              <ol className="admin-stock-history-list">
                {movimientosStock.map((movimiento) => (
                  <li key={movimiento._id}>
                    <div className="admin-stock-history-main">
                      <strong>{movimiento.nombreProducto} · {[movimiento.talle, movimiento.color].filter(Boolean).join(' · ') || 'Stock general'}</strong>
                      <span>{ETIQUETAS_MOVIMIENTO[movimiento.tipo] || movimiento.tipo}{movimiento.sku ? ` · SKU ${movimiento.sku}` : ''}</span>
                      <small>{movimiento.motivo || (movimiento.tipo === 'venta' ? 'Venta online' : 'Sin motivo indicado')}{movimiento.usuarioEmail ? ` · ${movimiento.usuarioEmail}` : ''}{movimiento.referencia ? ` · Ref. ${movimiento.referencia}` : ''}</small>
                    </div>
                    <div className="admin-stock-history-change">
                      <b className={movimiento.cantidad < 0 ? 'negativo' : 'positivo'}>{movimiento.cantidad > 0 ? '+' : ''}{movimiento.cantidad}</b>
                      <span>{movimiento.stockAnterior} → {movimiento.stockNuevo}</span>
                      <time dateTime={movimiento.fecha}>{new Date(movimiento.fecha).toLocaleString('es-AR')}</time>
                    </div>
                  </li>
                ))}
              </ol>
            ) : <p>No hay movimientos registrados todavía. Las ventas, reposiciones y ajustes aparecerán acá.</p>}
          </section>
        </div>
      )}

      {vista === "envios" && <>
        <ConfiguracionTarifasEnvio token={token} />
      </>}

      {vista === "personalizacion" && <AdminPreciosPersonalizacion token={token} />}

      {vista === "postventa" && <AdminPostventa token={token} />}

      {vista === "proveedores" && <AdminProveedores token={token} recargarCatalogo={cargarCamisetas} />}

      {/* === ÓRDENES === */}
      {vista === "ordenes" && (
        <div className="admin-section">
          <h3>🧾 Órdenes de Usuarios</h3>
          <section className="admin-report-panel">
            <div><h4>Informes de ventas</h4><p>Filtrá por mes, fechas, usuario o producto y descargá el detalle en PDF.</p></div>
            <div className="admin-report-filters">
              <label>Mes<input type="month" value={filtrosReporte.mes} onChange={(event) => setFiltrosReporte((actual) => ({ ...actual, mes: event.target.value }))} /></label>
              <label>Desde<input type="date" value={filtrosReporte.desde} onChange={(event) => setFiltrosReporte((actual) => ({ ...actual, desde: event.target.value }))} /></label>
              <label>Hasta<input type="date" value={filtrosReporte.hasta} onChange={(event) => setFiltrosReporte((actual) => ({ ...actual, hasta: event.target.value }))} /></label>
              <label>Usuario<select value={filtrosReporte.usuario} onChange={(event) => setFiltrosReporte((actual) => ({ ...actual, usuario: event.target.value }))}><option value="">Todos los usuarios</option>{opcionesUsuariosReporte.map((usuario) => <option key={usuario._id} value={usuario._id}>{usuario.nombre} · {usuario.email}</option>)}</select></label>
              <label>Producto<select value={filtrosReporte.producto} onChange={(event) => setFiltrosReporte((actual) => ({ ...actual, producto: event.target.value }))}><option value="">Todos los productos</option>{opcionesProductosReporte.map((producto) => <option key={producto.id} value={producto.id}>{producto.nombre}</option>)}</select></label>
              <button type="button" className="admin-report-clear" onClick={() => setFiltrosReporte({ mes: '', desde: '', hasta: '', usuario: '', producto: '' })}>Limpiar filtros</button>
            </div>
            <div className="admin-report-download"><span>{ordenesFiltradasReporte.length} ventas · ${ordenesFiltradasReporte.reduce((suma, orden) => suma + Number(orden.total || 0), 0).toLocaleString('es-AR')}</span><button className="exportar-btn pdf" type="button" onClick={() => exportarPDF(ordenesFiltradasReporte)}>📄 Descargar reporte PDF</button></div>
          </section>
          <div className="admin-lista">
            {ordenes.map((o) => (
              <div key={o._id} className="admin-card orden-admin">
                <div>
                  <h4 className="admin-order-title">{o.nombrePedido || `Pedido #${String(o._id).slice(-6).toUpperCase()}`}</h4>
                  <p>
                    <strong>Usuario:</strong> {o.usuario?.nombre || "—"}
                  </p>
                  <p><strong>Email:</strong> {o.usuario?.email || '—'}</p>
                  <p><strong>Número de orden:</strong> {o._id}</p>
                  <p>
                    <strong>Fecha:</strong> {new Date(o.fecha).toLocaleString('es-AR')}
                  </p>
                  <p><strong>Subtotal:</strong> ${Number(o.subtotal ?? 0).toLocaleString('es-AR')}{Number(o.descuentoMonto || 0) > 0 && ` · Descuento: −$${Number(o.descuentoMonto).toLocaleString('es-AR')}`}</p>
                  <p>
                    <strong>Total:</strong> ${Number(o.total || 0).toLocaleString('es-AR')}
                  </p>
                  <p><strong>Envío:</strong> {Number(o.costoEnvio || 0) === 0 ? 'Sin cargo' : `$${Number(o.costoEnvio).toLocaleString('es-AR')}`}</p>
                  {o.direccionEnvio && <address className="admin-order-address">
                    <strong>{(o.envio || o.envioCorreoArgentino)?.deliveredType === 'S' ? 'Retiro en sucursal:' : 'Entregar en:'}</strong> {(o.envio || o.envioCorreoArgentino)?.deliveredType === 'S'
                      ? `${(o.envio || o.envioCorreoArgentino).agencyName || (o.envio || o.envioCorreoArgentino).agency || 'Sucursal'} · ${(o.envio || o.envioCorreoArgentino).agency || ''}`
                      : [
                      `${o.direccionEnvio.calle || ''} ${o.direccionEnvio.numero || ''}`.trim(),
                      o.direccionEnvio.pisoDepartamento,
                      o.direccionEnvio.departamento && `Dpto. ${o.direccionEnvio.departamento}`,
                      o.direccionEnvio.localidad,
                      o.direccionEnvio.provincia,
                      o.direccionEnvio.codigoPostal,
                      o.direccionEnvio.telefono && `Tel. ${o.direccionEnvio.telefono}`,
                    ].filter(Boolean).join(' · ')}
                  </address>}
                  <p><strong>Pago:</strong> {esVentaPagada(o) ? 'Aprobado' : o.paymentStatus || 'A confirmar'}</p>
                  {o.incidenciaStock && <p role="alert"><strong>Disponibilidad:</strong> {o.incidenciaStock}</p>}
                            {o.codigoCupon && (
            <p style={{ color: "#87cefa" }}>
              🎟️ <strong>Cupón:</strong> {o.codigoCupon} —{" "}
              {o.descuentoAplicado}% de descuento
            </p>
          )}
                  <section className="admin-order-products">
                    <h4>Productos del pedido ({(o.productos || []).length})</h4>
                    {(o.productos || []).map((producto, indice) => {
                      const nombreProducto = producto.nombreProducto || producto.camiseta?.nombre || 'Producto';
                      const imagen = producto.imagenProducto || producto.camiseta?.imagen;
                      const precioLinea = producto.esPersonalizada ? Number(producto.precioCalculado || 0) : Number(producto.precioUnitario || 0) * Number(producto.cantidad || 1);
                      return <article className="admin-order-product" key={`${producto.camiseta?._id || nombreProducto}-${indice}`}>
                        {imagen && <ImagenAmpliable src={imagen} alt={nombreProducto} className="admin-order-image-trigger" configuracion3D={obtenerConfiguracion3DPedido(producto, producto.detallesCustom?.[0])} />}
                        <div className="admin-order-product-main">
                          <strong>{nombreProducto}</strong>
                          <span>{[producto.marcaProducto || producto.camiseta?.marca, producto.equipoProducto || producto.camiseta?.equipo, producto.categoriaProducto].filter(Boolean).join(' · ')}</span>
                          <span>Cantidad: {producto.cantidad || 1}{producto.talle ? ` · Talle: ${producto.talle}` : ''}{producto.color ? ` · Color: ${producto.color}` : ''}{producto.sku ? ` · SKU: ${producto.sku}` : ''}</span>
                          <span>Precio unitario: ${Number(producto.precioUnitario || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' })} · Subtotal: {precioLinea.toLocaleString('es-AR', { style: 'currency', currency: 'ARS' })}</span>
                          {producto.esPersonalizada && <>
                            <span className="admin-order-custom-meta">Diseño personalizado · Patrón {producto.personalizacion?.modeloBase || '—'} · Colores {producto.personalizacion?.colores?.principal || '—'} / {producto.personalizacion?.colores?.secundario || '—'}</span>
                            <span>Escudo de camiseta: {producto.personalizacion?.escudoUrl ? `lado ${producto.personalizacion.escudoLadoCamiseta || 'izquierdo'} del jugador` : 'sin escudo'} · Número en el pecho: {producto.personalizacion?.frente?.tieneNumero ? `${producto.personalizacion.frente.numero || ''} · ${producto.personalizacion.frente.ubicacion || 'centro'}` : 'no'}</span>
                            {producto.personalizacion?.espalda && <span>Estampado: {producto.personalizacion.espalda.nombre || 'Sin nombre'} #{producto.personalizacion.espalda.numero || '—'} · Tipografías {producto.personalizacion.espalda.tipografiaNombre || producto.personalizacion.espalda.tipografia || '—'} / {producto.personalizacion.espalda.tipografiaNumero || '—'}</span>}
                            {!!producto.personalizacion?.equipacion?.prendasPersonalizadas?.length && <div className="admin-order-custom-meta"><strong>Prendas personalizadas del conjunto:</strong>{producto.personalizacion.equipacion.prendasPersonalizadas.map((prenda, prendaIndice) => <span key={`${prenda.tipo}-${prendaIndice}`}>{prenda.tipo === 'pantalones' ? 'Pantalón' : 'Medias'} · {prenda.patron} · {prenda.colorPrincipal}/{prenda.colorSecundario} · ${(Number(prenda.precioUnitario) || 0).toLocaleString('es-AR')} c/u · {(prenda.talles || []).map((talle, integranteIndice) => `${producto.detallesCustom?.[integranteIndice]?.nombre || `Integrante ${integranteIndice + 1}`}: ${talle}`).join(' · ')}</span>)}</div>}
                            {producto.personalizacion?.pantalon && <div className="admin-order-custom-meta"><strong>Personalización del pantalón:</strong><span>{producto.personalizacion.pantalon.numeroFrente === true ? `Número delantero (${producto.personalizacion.pantalon.numeroLado || 'lateral'}) · ${producto.personalizacion.pantalon.numeroTamano || 100}%: ${(producto.detallesCustom || []).map((jugador) => `${jugador.nombre || 'Integrante'} #${jugador.numero || '—'}`).join(' · ')}` : producto.personalizacion.pantalon.numeroFrente === false ? 'Sin número' : producto.personalizacion.pantalon.numeroEspalda ? `Número en pedido anterior: ${(producto.detallesCustom || []).map((jugador) => `${jugador.nombre || 'Integrante'} #${jugador.numero || '—'}`).join(' · ')}` : 'Sin número'} · {producto.personalizacion.pantalon.incluirEscudo ? `Escudo delantero (${producto.personalizacion.pantalon.escudoLado || 'lateral'}) · ${producto.personalizacion.pantalon.escudoTamano || 100}%` : 'Sin escudo delantero'} · {[producto.personalizacion.pantalon.patrocinadorIzquierdo, producto.personalizacion.pantalon.patrocinadorDerecho].filter(Boolean).length} patrocinador(es) traseros</span><div className="admin-order-pants-logos">{producto.personalizacion.pantalon.escudoUrl && <img src={producto.personalizacion.pantalon.escudoUrl} alt="Escudo delantero del pantalón" />}{producto.personalizacion.pantalon.patrocinadorIzquierdo && <img src={producto.personalizacion.pantalon.patrocinadorIzquierdo} alt="Patrocinador trasero izquierdo del pantalón" />}{producto.personalizacion.pantalon.patrocinadorDerecho && <img src={producto.personalizacion.pantalon.patrocinadorDerecho} alt="Patrocinador trasero derecho del pantalón" />}</div></div>}
                            {!!producto.personalizacion?.equipacion?.articulos?.length && <div className="admin-order-custom-meta"><strong>Conjunto por integrante:</strong>{producto.personalizacion.equipacion.articulos.map((articulo, articuloIndice) => {
                              const lineasGrupo = (o.productos || []).filter((candidato) => candidato.grupoPedidoId && candidato.grupoPedidoId === producto.grupoPedidoId && !candidato.esPersonalizada && candidato.categoriaProducto === articulo.categoriaProducto);
                              const tallesPorIntegrante = (articulo.talles || []).map((talleIntegrante, integranteIndice) => `${producto.detallesCustom?.[integranteIndice]?.nombre || `Integrante ${integranteIndice + 1}`}: ${talleIntegrante}`).join(' · ');
                              return <span key={`${articulo.productoId}-${articuloIndice}`}>{lineasGrupo[0]?.nombreProducto || (articulo.categoriaProducto === 'pantalones' ? 'Pantalón' : 'Medias')} · {articulo.color || 'Color sin especificar'} · {tallesPorIntegrante || `${lineasGrupo.reduce((total, linea) => total + Number(linea.cantidad || 0), 0)} unidades`}</span>;
                            })}</div>}
                            {!!producto.detallesCustom?.length && <div className="admin-order-custom-gallery">{producto.detallesCustom.map((jugador, jugadorIndice) => <div key={`${jugador.id || jugadorIndice}`}><strong>{jugador.nombre || `Integrante ${jugadorIndice + 1}`} · #{jugador.numero || '—'} · {jugador.talle || 'Sin talle'}{jugador.esArquero ? ' · Arquero' : ''}</strong><div>{jugador.imagenUniforme3D ? <ImagenAmpliable src={jugador.imagenUniforme3D} alt={`${jugador.nombre || 'Integrante'} · uniforme personalizado`} className="admin-order-gallery-image-trigger" configuracion3D={obtenerConfiguracion3DPedido(producto, jugador)} /> : <>{jugador.imagenFrente && <ImagenAmpliable src={jugador.imagenFrente} alt={`${jugador.nombre || 'Integrante'} · frente`} className="admin-order-gallery-image-trigger" configuracion3D={obtenerConfiguracion3DPedido(producto, jugador)} />}{jugador.imagenEspalda && <ImagenAmpliable src={jugador.imagenEspalda} alt={`${jugador.nombre || 'Integrante'} · espalda`} className="admin-order-gallery-image-trigger" configuracion3D={obtenerConfiguracion3DPedido(producto, jugador)} />}</>}</div></div>)}</div>}
                          </>}
                        </div>
                      </article>;
                    })}
                  </section>
                  <p>
                    <strong>Estado:</strong>{" "}
                    <select
  value={o.estado}
  onChange={(e) => actualizarEstadoOrden(o._id, e.target.value)}
>
                      <option value="Pendiente">Pendiente</option>
                      <option value="Enviado">Enviado</option>
                      <option value="Entregado">Entregado</option>
                    </select>
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* === USUARIOS === */}
      {vista === "usuarios" && (
        <section className="admin-section admin-users">
          <header className="admin-users-heading"><div><span className="admin-users-kicker">GESTIÓN DE CUENTAS</span><h3>👥 Usuarios</h3><p>Consultá los perfiles registrados y administrá sus permisos.</p></div><label className="admin-users-search"><span aria-hidden="true">⌕</span><input type="search" value={busquedaUsuarios} onChange={(evento) => setBusquedaUsuarios(evento.target.value)} placeholder="Buscar por nombre, correo o rol" aria-label="Buscar usuarios por nombre, correo o rol" /></label></header>
          <div className="admin-users-metrics"><article><span>Usuarios registrados</span><strong>{usuarios.length}</strong></article><article><span>Administradores</span><strong>{usuarios.filter((usuario) => usuario.rol === 'admin').length}</strong></article><article><span>Resultados</span><strong>{usuariosFiltrados.length}</strong></article></div>
          <div className="admin-users-grid">
            {usuariosFiltrados.map((u) => (
              <article key={u._id} className="admin-user-card">
                <div className="admin-user-card-heading">
                  {u.foto ? <img className="admin-user-avatar" src={u.foto} alt="" /> : <span className="admin-user-avatar admin-user-avatar-initials" aria-hidden="true">{String(u.nombre || '?').trim().split(/\s+/).slice(0, 2).map((parte) => parte[0]).join('').toUpperCase()}</span>}
                  <div className="admin-user-identity"><strong>{u.nombre || 'Sin nombre'}</strong><a href={`mailto:${u.email}`}>{u.email}</a></div>
                  <span className={`admin-user-role-badge ${u.rol === 'admin' ? 'is-admin' : ''}`}>{u.rol === 'admin' ? 'Administrador' : 'Usuario'}</span>
                </div>
                <div className="admin-user-card-footer"><label>Permisos<select value={u.rol} onChange={(evento) => cambiarRol(u._id, evento.target.value)}><option value="user">Usuario</option><option value="admin">Administrador</option></select></label><small>Registrado {u.createdAt ? new Date(u.createdAt).toLocaleDateString('es-AR', { dateStyle: 'medium' }) : '—'}</small></div>
                <button type="button" className="admin-user-delete" onClick={() => eliminarUsuario(u._id)}>Eliminar cuenta</button>
              </article>
            ))}
          </div>
          {!usuariosFiltrados.length && <div className="admin-users-empty">{usuarios.length ? 'No hay usuarios que coincidan con la búsqueda.' : 'Todavía no hay usuarios registrados.'}</div>}
        </section>
      )}
      {/* === CUPONES === */}
{vista === "cupones" && (
  <div className="admin-section">
    <AdminCupones />
  </div>
)}
    </div>

  );
}

export default AdminPanel;
