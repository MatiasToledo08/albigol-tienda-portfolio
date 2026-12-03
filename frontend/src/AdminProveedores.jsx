import React, { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import API_URL from './config';
import { confirmarConToast } from './notificaciones';

const FORMULARIO_VACIO = {
  codigo: '', nombre: '', razonSocial: '', cuit: '', contacto: '', cargoContacto: '', email: '', telefono: '', whatsapp: '', sitioWeb: '',
  direccion: '', localidad: '', provincia: '', codigoPostal: '', pais: 'Argentina', rubros: '', marcas: '', condicionesPago: '', plazoEntregaDias: '0',
  montoMinimoCompra: '0', moneda: 'ARS', notas: '', activo: true,
};
const cabecera = (token) => ({ headers: { Authorization: `Bearer ${token}` } });
const listaDesdeTexto = (valor) => String(valor || '').split(/[,;\n]/).map((item) => item.trim()).filter(Boolean);
const dinero = (valor, moneda = 'ARS') => Number(valor || 0).toLocaleString('es-AR', { style: 'currency', currency: moneda });
const fecha = (valor) => valor ? new Date(valor).toLocaleDateString('es-AR') : '—';
const nombreEstado = { pendiente: 'Pendiente de recepción', procesando: 'Procesando recepción', parcial: 'Recepción parcial', recibida: 'Recibida', cancelada: 'Cancelada' };

export default function AdminProveedores({ token, recargarCatalogo }) {
  const [proveedores, setProveedores] = useState([]);
  const [compras, setCompras] = useState([]);
  const [formulario, setFormulario] = useState(FORMULARIO_VACIO);
  const [editando, setEditando] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('todos');
  const [proveedorCompraId, setProveedorCompraId] = useState('');
  const [filtroCompraProveedorId, setFiltroCompraProveedorId] = useState('');
  const [formCompra, setFormCompra] = useState(null);
  const [recibiendo, setRecibiendo] = useState({});
  const [cantidadesRecepcion, setCantidadesRecepcion] = useState({});

  const cargar = useCallback(async () => {
    try {
      const [respuestaProveedores, respuestaCompras] = await Promise.all([
        axios.get(`${API_URL}/proveedores`, cabecera(token)),
        axios.get(`${API_URL}/proveedores/compras`, cabecera(token)),
      ]);
      setProveedores(Array.isArray(respuestaProveedores.data) ? respuestaProveedores.data : []);
      setCompras(Array.isArray(respuestaCompras.data) ? respuestaCompras.data : []);
    } catch (error) {
      toast.error(error.response?.data?.mensaje || 'No se pudieron cargar proveedores y compras.');
    }
  }, [token]);

  useEffect(() => { cargar(); }, [cargar]);

  const cambiarCampo = (event) => {
    const { name, value, type, checked } = event.target;
    setFormulario((actual) => ({ ...actual, [name]: type === 'checkbox' ? checked : value }));
  };

  const visibles = useMemo(() => proveedores.filter((proveedor) => {
    const termino = busqueda.trim().toLocaleLowerCase('es');
    const coincideTexto = !termino || [proveedor.nombre, proveedor.razonSocial, proveedor.codigo, proveedor.cuit, proveedor.email, proveedor.localidad, proveedor.provincia, ...(proveedor.rubros || []), ...(proveedor.marcas || [])]
      .filter(Boolean).some((valor) => String(valor).toLocaleLowerCase('es').includes(termino));
    const coincideEstado = filtroEstado === 'todos' || (filtroEstado === 'activos' ? proveedor.activo !== false : proveedor.activo === false);
    return coincideTexto && coincideEstado;
  }), [proveedores, busqueda, filtroEstado]);

  const estadisticas = useMemo(() => ({
    activos: proveedores.filter((proveedor) => proveedor.activo !== false).length,
    productos: proveedores.reduce((total, proveedor) => total + (proveedor.productos || []).length, 0),
    comprasPendientes: compras.filter((compra) => ['pendiente', 'parcial'].includes(compra.estado)).length,
    recepciones: compras.filter((compra) => compra.estado === 'recibida').length,
  }), [proveedores, compras]);

  const guardar = async (event) => {
    event.preventDefault();
    if (formulario.cuit && formulario.cuit.replace(/\D/g, '').length !== 11) {
      toast.error('El CUIT debe tener 11 dígitos.');
      return;
    }
    setGuardando(true);
    const payload = {
      ...formulario,
      rubros: listaDesdeTexto(formulario.rubros),
      marcas: listaDesdeTexto(formulario.marcas),
      plazoEntregaDias: Number(formulario.plazoEntregaDias || 0),
      montoMinimoCompra: Number(formulario.montoMinimoCompra || 0),
    };
    try {
      if (editando) await axios.put(`${API_URL}/proveedores/${editando}`, payload, cabecera(token));
      else await axios.post(`${API_URL}/proveedores`, payload, cabecera(token));
      toast.success(editando ? 'Proveedor actualizado.' : 'Proveedor agregado.');
      setFormulario(FORMULARIO_VACIO);
      setEditando(null);
      await cargar();
    } catch (error) {
      toast.error(error.response?.data?.mensaje || 'No se pudo guardar el proveedor.');
    } finally {
      setGuardando(false);
    }
  };

  const editar = (proveedor) => {
    setEditando(proveedor._id);
    setFormulario({
      ...FORMULARIO_VACIO,
      ...proveedor,
      cuit: proveedor.cuit || '',
      rubros: (proveedor.rubros || []).join(', '),
      marcas: (proveedor.marcas || []).join(', '),
      plazoEntregaDias: String(proveedor.plazoEntregaDias || 0),
      montoMinimoCompra: String(proveedor.montoMinimoCompra || 0),
      activo: proveedor.activo !== false,
    });
      document.querySelector('.admin-proveedor-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const quitar = async (proveedor) => {
    if (!await confirmarConToast(`¿Querés eliminar al proveedor “${proveedor.nombre}”?`)) return;
    try {
      await axios.delete(`${API_URL}/proveedores/${proveedor._id}`, cabecera(token));
      toast.success('Proveedor eliminado.');
      await cargar();
    } catch (error) {
      toast.error(error.response?.data?.mensaje || 'No se pudo eliminar el proveedor.');
    }
  };

  const nuevoFormularioCompra = (proveedor) => {
    setProveedorCompraId(proveedor._id);
    setFormCompra({ numeroOrden: '', numeroFactura: '', fechaPedido: new Date().toISOString().slice(0, 10), fechaEntregaEstimada: '', moneda: proveedor.moneda || 'ARS', costoEnvio: '', observaciones: '', productos: [] });
  };

  const proveedorSeleccionado = proveedores.find((proveedor) => proveedor._id === proveedorCompraId);
  const productosDelProveedor = proveedorSeleccionado?.productos || [];

  const cambiarLineaCompra = (indice, campo, valor) => setFormCompra((actual) => ({
    ...actual,
    productos: actual.productos.map((linea, lineaIndice) => {
      if (lineaIndice !== indice) return linea;
      if (campo === 'producto') {
        const producto = productosDelProveedor.find((item) => item._id === valor);
        const variante = producto?.stockPorTalle?.[0];
        return { producto: valor, talle: variante?.talle || '', color: variante?.color || '', cantidad: '1', costoUnitario: producto?.costoCompra ? String(producto.costoCompra) : '' };
      }
      return { ...linea, [campo]: valor };
    }),
  }));

  const guardarCompra = async (event) => {
    event.preventDefault();
    if (!proveedorSeleccionado || !formCompra?.productos.length) {
      toast.error('Seleccioná al menos un producto de este proveedor.');
      return;
    }
    if (formCompra.productos.some((linea) => !linea.producto || Number(linea.cantidad) < 1 || Number(linea.costoUnitario) < 0)) {
      toast.error('Completá el producto, la cantidad y el costo de cada renglón.');
      return;
    }
    setGuardando(true);
    try {
      await axios.post(`${API_URL}/proveedores/compras`, {
        ...formCompra,
        proveedor: proveedorCompraId,
        costoEnvio: Number(formCompra.costoEnvio || 0),
        productos: formCompra.productos.map((linea) => ({ ...linea, cantidad: Number(linea.cantidad), costoUnitario: Number(linea.costoUnitario) })),
      }, cabecera(token));
      toast.success('Orden de compra registrada. Podés cargar la mercadería cuando llegue.');
      setFormCompra(null);
      setProveedorCompraId('');
      await cargar();
    } catch (error) {
      toast.error(error.response?.data?.mensaje || 'No se pudo registrar la orden de compra.');
    } finally {
      setGuardando(false);
    }
  };

  const recibirCompra = async (compra) => {
    const cantidades = cantidadesRecepcion[compra._id] || {};
    const productos = compra.productos.map((item) => ({ itemId: item._id, cantidad: Number(cantidades[item._id] ?? Math.max(0, item.cantidad - item.cantidadRecibida)) })).filter((item) => item.cantidad > 0);
    if (!productos.length) {
      toast.error('Ingresá al menos una cantidad recibida.');
      return;
    }
    if (!await confirmarConToast('Al confirmar, las unidades recibidas se sumarán al inventario y quedarán asentadas en el historial de stock. ¿Continuar?')) return;
    setRecibiendo((actual) => ({ ...actual, [compra._id]: true }));
    try {
      const { data } = await axios.post(`${API_URL}/proveedores/compras/${compra._id}/recibir`, { productos }, cabecera(token));
      toast.success(data.compra?.estado === 'recibida' ? 'Compra recibida e inventario actualizado.' : 'Recepción parcial guardada e inventario actualizado.');
      setCantidadesRecepcion((actual) => { const copia = { ...actual }; delete copia[compra._id]; return copia; });
      await Promise.all([cargar(), recargarCatalogo?.()]);
    } catch (error) {
      toast.error(error.response?.data?.mensaje || 'No se pudo registrar la recepción.');
    } finally {
      setRecibiendo((actual) => ({ ...actual, [compra._id]: false }));
    }
  };

  const cambiarPago = async (compraId, estadoPago) => {
    try {
      await axios.patch(`${API_URL}/proveedores/compras/${compraId}/pago`, { estadoPago }, cabecera(token));
      toast.success('Estado de pago actualizado.');
      await cargar();
    } catch (error) {
      toast.error(error.response?.data?.mensaje || 'No se pudo actualizar el pago.');
    }
  };

  const cancelarCompra = async (compra) => {
    if (!await confirmarConToast(`¿Cancelar la orden ${compra.numeroOrden}?`)) return;
    try {
      await axios.post(`${API_URL}/proveedores/compras/${compra._id}/cancelar`, {}, cabecera(token));
      toast.success('Orden de compra cancelada.');
      await cargar();
    } catch (error) {
      toast.error(error.response?.data?.mensaje || 'No se pudo cancelar la orden.');
    }
  };

  const comprasVisibles = compras.filter((compra) => !filtroCompraProveedorId || String(compra.proveedor?._id || compra.proveedor) === filtroCompraProveedorId);

  return (
    <div className="admin-section admin-proveedores">
      <div className="admin-suppliers-heading"><div><h3>🏭 Proveedores</h3><p>Datos comerciales, productos asociados, órdenes de compra y recepción de mercadería.</p></div><button type="button" onClick={cargar}>Actualizar datos</button></div>

      <div className="admin-suppliers-metrics">
        <article><span>Proveedores activos</span><strong>{estadisticas.activos}</strong></article>
        <article><span>Productos vinculados</span><strong>{estadisticas.productos}</strong></article>
        <article><span>Compras por recibir</span><strong>{estadisticas.comprasPendientes}</strong></article>
        <article><span>Compras recibidas</span><strong>{estadisticas.recepciones}</strong></article>
      </div>

      <details className="admin-supplier-editor" open={!proveedores.length || Boolean(editando)}>
        <summary>{editando ? `Editar proveedor · ${formulario.nombre}` : 'Agregar un proveedor'}</summary>
        <form className="admin-proveedor-form" onSubmit={guardar}>
          <div className="admin-supplier-form-section"><h4>Identificación comercial</h4><div className="admin-supplier-grid">
            <label>Código interno<input name="codigo" value={formulario.codigo} onChange={cambiarCampo} maxLength="32" placeholder="Ej.: PROV-001" /></label>
            <label>Nombre comercial<input name="nombre" value={formulario.nombre} onChange={cambiarCampo} maxLength="120" required placeholder="Ej.: Distribuidora deportiva" /></label>
            <label>Razón social<input name="razonSocial" value={formulario.razonSocial} onChange={cambiarCampo} maxLength="160" placeholder="Razón social registrada" /></label>
            <label>CUIT<input name="cuit" value={formulario.cuit} onChange={(event) => setFormulario((actual) => ({ ...actual, cuit: event.target.value.replace(/\D/g, '').slice(0, 11) }))} inputMode="numeric" maxLength="11" placeholder="11 dígitos" /></label>
            <label>Rubro o productos que provee<input name="rubros" value={formulario.rubros} onChange={cambiarCampo} placeholder="Camisetas, botines, medias…" /></label>
            <label>Marcas que distribuye<input name="marcas" value={formulario.marcas} onChange={cambiarCampo} placeholder="Adidas, Nike…" /></label>
          </div></div>

          <div className="admin-supplier-form-section"><h4>Contacto y domicilio</h4><div className="admin-supplier-grid">
            <label>Persona de contacto<input name="contacto" value={formulario.contacto} onChange={cambiarCampo} maxLength="120" placeholder="Nombre y apellido" /></label>
            <label>Área o cargo<input name="cargoContacto" value={formulario.cargoContacto} onChange={cambiarCampo} maxLength="100" placeholder="Ventas, representante…" /></label>
            <label>Correo electrónico<input name="email" type="email" value={formulario.email} onChange={cambiarCampo} maxLength="160" placeholder="proveedor@correo.com" /></label>
            <label>Teléfono<input name="telefono" value={formulario.telefono} onChange={cambiarCampo} maxLength="40" placeholder="+54…" /></label>
            <label>WhatsApp<input name="whatsapp" value={formulario.whatsapp} onChange={cambiarCampo} maxLength="40" placeholder="+54…" /></label>
            <label>Sitio web o catálogo<input name="sitioWeb" type="url" value={formulario.sitioWeb} onChange={cambiarCampo} maxLength="240" placeholder="https://…" /></label>
            <label className="ancho-completo">Calle y número<input name="direccion" value={formulario.direccion} onChange={cambiarCampo} maxLength="240" placeholder="Domicilio comercial" /></label>
            <label>Localidad<input name="localidad" value={formulario.localidad} onChange={cambiarCampo} maxLength="120" /></label>
            <label>Provincia<input name="provincia" value={formulario.provincia} onChange={cambiarCampo} maxLength="120" /></label>
            <label>Código postal<input name="codigoPostal" value={formulario.codigoPostal} onChange={cambiarCampo} maxLength="20" /></label>
            <label>País<input name="pais" value={formulario.pais} onChange={cambiarCampo} maxLength="80" /></label>
          </div></div>

          <div className="admin-supplier-form-section"><h4>Condiciones de compra</h4><div className="admin-supplier-grid">
            <label>Condiciones de pago<input name="condicionesPago" value={formulario.condicionesPago} onChange={cambiarCampo} maxLength="240" placeholder="Contado, transferencia a 30 días…" /></label>
            <label>Plazo habitual de entrega<input name="plazoEntregaDias" type="number" min="0" max="3650" step="1" value={formulario.plazoEntregaDias} onChange={cambiarCampo} /><small>Días desde que se confirma el pedido.</small></label>
            <label>Compra mínima<input name="montoMinimoCompra" type="number" min="0" step="0.01" value={formulario.montoMinimoCompra} onChange={cambiarCampo} /></label>
            <label>Moneda<select name="moneda" value={formulario.moneda} onChange={cambiarCampo}><option value="ARS">Pesos argentinos (ARS)</option><option value="USD">Dólares (USD)</option></select></label>
            <label className="ancho-completo">Notas internas<textarea name="notas" value={formulario.notas} onChange={cambiarCampo} maxLength="1000" rows="3" placeholder="Referencias, días de atención, condiciones especiales…" /></label>
            <label className="admin-supplier-active"><input name="activo" type="checkbox" checked={formulario.activo} onChange={cambiarCampo} /> Proveedor habilitado para nuevas compras</label>
          </div></div>
          <div className="admin-proveedor-actions"><button type="submit" disabled={guardando}>{guardando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Agregar proveedor'}</button>{editando && <button type="button" onClick={() => { setEditando(null); setFormulario(FORMULARIO_VACIO); }}>Cancelar</button>}</div>
        </form>
      </details>

      <div className="admin-supplier-search"><input value={busqueda} onChange={(event) => setBusqueda(event.target.value)} placeholder="Buscar por nombre, CUIT, rubro, marca o localidad" aria-label="Buscar proveedores" /><select value={filtroEstado} onChange={(event) => setFiltroEstado(event.target.value)} aria-label="Filtrar proveedores"><option value="todos">Todos</option><option value="activos">Activos</option><option value="inactivos">Inactivos</option></select></div>
      <div className="admin-proveedor-lista">
        {!visibles.length ? <p className="admin-supplier-empty">No hay proveedores que coincidan con la búsqueda.</p> : visibles.map((proveedor) => {
          const productos = proveedor.productos || [];
          const bajoStock = productos.filter((producto) => {
            const variantes = producto.stockPorTalle || [];
            const menorVariante = variantes.length ? Math.min(...variantes.map((variante) => Number(variante.stock || 0))) : Number(producto.stock || 0);
            return menorVariante <= Number(producto.stockMinimo ?? 3);
          }).length;
          const tieneCompras = compras.some((compra) => String(compra.proveedor?._id || compra.proveedor) === String(proveedor._id));
          return <article className={`admin-proveedor-card ${proveedor.activo === false ? 'inactivo' : ''}`} key={proveedor._id}>
            <div className="admin-supplier-card-header"><div><span className="admin-supplier-code">{proveedor.codigo || 'PROVEEDOR'}{proveedor.cuit ? ` · CUIT ${proveedor.cuit}` : ''}</span><h4>{proveedor.nombre}</h4>{proveedor.razonSocial && <p>{proveedor.razonSocial}</p>}</div><span className={`admin-supplier-status ${proveedor.activo === false ? 'off' : ''}`}>{proveedor.activo === false ? 'Inactivo' : 'Activo'}</span></div>
            <div className="admin-supplier-facts">
              {(proveedor.contacto || proveedor.cargoContacto) && <span>👤 {proveedor.contacto || 'Contacto'}{proveedor.cargoContacto ? ` · ${proveedor.cargoContacto}` : ''}</span>}
              {proveedor.email && <a href={`mailto:${proveedor.email}`}>✉️ {proveedor.email}</a>}
              {proveedor.telefono && <a href={`tel:${proveedor.telefono}`}>☎️ {proveedor.telefono}</a>}
              {proveedor.whatsapp && <a href={`https://wa.me/${proveedor.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">WhatsApp {proveedor.whatsapp}</a>}
              {(proveedor.direccion || proveedor.localidad || proveedor.provincia) && <span>📍 {[proveedor.direccion, proveedor.codigoPostal, proveedor.localidad, proveedor.provincia, proveedor.pais].filter(Boolean).join(' · ')}</span>}
              {proveedor.sitioWeb && <a href={/^https?:\/\//i.test(proveedor.sitioWeb) ? proveedor.sitioWeb : `https://${proveedor.sitioWeb}`} target="_blank" rel="noreferrer">🌐 Catálogo / sitio web</a>}
            </div>
            <div className="admin-supplier-tags">{(proveedor.rubros || []).map((rubro) => <span key={`r-${rubro}`}>{rubro}</span>)}{(proveedor.marcas || []).map((marca) => <span key={`m-${marca}`} className="marca">{marca}</span>)}</div>
            <div className="admin-supplier-commercial">{proveedor.condicionesPago && <span>Pago: {proveedor.condicionesPago}</span>}<span>Entrega: {Number(proveedor.plazoEntregaDias || 0) ? `${proveedor.plazoEntregaDias} días` : 'A coordinar'}</span><span>Mínimo: {dinero(proveedor.montoMinimoCompra, proveedor.moneda)}</span></div>
            <div className="admin-supplier-product-heading"><strong>Productos vinculados · {productos.length}</strong>{bajoStock > 0 && <span className="admin-supplier-low-stock">{bajoStock} con stock bajo</span>}</div>
            {productos.length > 0 && <ul className="admin-supplier-product-list">{productos.map((producto) => <li key={producto._id}><img src={producto.imagen || '/logo.png'} alt="" /><span><strong>{producto.nombre}</strong><small>{producto.categoriaProducto}{producto.codigoProveedor ? ` · Cód. ${producto.codigoProveedor}` : ''}</small></span><span className="admin-supplier-product-price">{Number(producto.costoCompra || 0) > 0 ? `Costo ${dinero(producto.costoCompra, producto.monedaCosto)}` : 'Costo sin cargar'}<small>Stock: {producto.stock || 0}</small></span></li>)}</ul>}
            {proveedor.notas && <p className="admin-supplier-notes">{proveedor.notas}</p>}
            <div className="admin-proveedor-actions"><button type="button" onClick={() => nuevoFormularioCompra(proveedor)} disabled={proveedor.activo === false}>Registrar compra</button><button type="button" onClick={() => editar(proveedor)}>Editar datos</button><button type="button" className="eliminar" onClick={() => quitar(proveedor)} disabled={productos.length > 0 || tieneCompras} title={productos.length > 0 || tieneCompras ? 'Desactivá al proveedor para conservar las relaciones e historial.' : 'Eliminar proveedor'}>Eliminar</button></div>
          </article>;
        })}
      </div>

      {formCompra && proveedorSeleccionado && <section className="admin-purchase-editor">
        <div className="admin-supplier-card-header"><div><span className="admin-supplier-code">Nueva orden de compra</span><h4>{proveedorSeleccionado.nombre}</h4></div><button type="button" onClick={() => { setFormCompra(null); setProveedorCompraId(''); }}>Cerrar</button></div>
        <form onSubmit={guardarCompra}>
          <div className="admin-supplier-grid"><label>Número de orden<input value={formCompra.numeroOrden} onChange={(event) => setFormCompra((actual) => ({ ...actual, numeroOrden: event.target.value }))} maxLength="80" placeholder="Se genera automáticamente si queda vacío" /></label><label>Número de factura<input value={formCompra.numeroFactura} onChange={(event) => setFormCompra((actual) => ({ ...actual, numeroFactura: event.target.value }))} maxLength="80" placeholder="Opcional" /></label><label>Fecha del pedido<input type="date" value={formCompra.fechaPedido} onChange={(event) => setFormCompra((actual) => ({ ...actual, fechaPedido: event.target.value }))} required /></label><label>Entrega estimada<input type="date" value={formCompra.fechaEntregaEstimada} onChange={(event) => setFormCompra((actual) => ({ ...actual, fechaEntregaEstimada: event.target.value }))} /></label><label>Moneda<select value={formCompra.moneda} onChange={(event) => setFormCompra((actual) => ({ ...actual, moneda: event.target.value }))}><option value="ARS">ARS</option><option value="USD">USD</option></select></label><label>Costo de envío<input type="number" min="0" step="0.01" value={formCompra.costoEnvio} onChange={(event) => setFormCompra((actual) => ({ ...actual, costoEnvio: event.target.value }))} /></label></div>
          <div className="admin-purchase-lines-heading"><h5>Productos de la orden</h5><button type="button" onClick={() => setFormCompra((actual) => ({ ...actual, productos: [...actual.productos, { producto: '', talle: '', color: '', cantidad: '1', costoUnitario: '' }] }))}>Agregar renglón</button></div>
          {!productosDelProveedor.length && <p>Primero asigná productos a este proveedor desde la ficha de cada producto.</p>}
          {formCompra.productos.map((linea, indice) => {
            const producto = productosDelProveedor.find((item) => item._id === linea.producto);
            const variantes = producto?.stockPorTalle || [];
            const requiereVariantes = Boolean((producto?.stockPorTalle || []).length || (producto?.talles || []).length);
            return <div className="admin-purchase-line" key={indice}>
              <label>Producto<select value={linea.producto} onChange={(event) => cambiarLineaCompra(indice, 'producto', event.target.value)} required><option value="">Seleccionar producto</option>{productosDelProveedor.map((item) => <option key={item._id} value={item._id}>{item.nombre}</option>)}</select></label>
              <label>Variante<select value={`${linea.talle}|||${linea.color}`} onChange={(event) => { const [talle, color] = event.target.value.split('|||'); cambiarLineaCompra(indice, 'talle', talle); cambiarLineaCompra(indice, 'color', color); }} disabled={!producto || !requiereVariantes}><option value="|||">General</option>{variantes.map((variante) => <option key={`${variante.talle}-${variante.color}`} value={`${variante.talle}|||${variante.color}`}>{[variante.talle, variante.color].filter(Boolean).join(' · ')}</option>)}</select>{requiereVariantes && !variantes.length && <small>Configurá las variantes en Inventario antes de crear la orden.</small>}</label>
              <label>Cantidad<input type="number" min="1" step="1" value={linea.cantidad} onChange={(event) => cambiarLineaCompra(indice, 'cantidad', event.target.value)} required /></label>
              <label>Costo unitario<input type="number" min="0" step="0.01" value={linea.costoUnitario} onChange={(event) => cambiarLineaCompra(indice, 'costoUnitario', event.target.value)} required /></label>
              <button type="button" className="eliminar" onClick={() => setFormCompra((actual) => ({ ...actual, productos: actual.productos.filter((_, lineaIndice) => lineaIndice !== indice) }))} aria-label="Quitar producto">Quitar</button>
            </div>;
          })}
          <label>Observaciones<textarea value={formCompra.observaciones} onChange={(event) => setFormCompra((actual) => ({ ...actual, observaciones: event.target.value }))} rows="3" maxLength="1200" placeholder="Condiciones de entrega, referencias o notas internas" /></label>
          <div className="admin-purchase-total"><span>{formCompra.productos.reduce((total, item) => total + (Number(item.cantidad) || 0) * (Number(item.costoUnitario) || 0), 0) ? 'Subtotal estimado' : 'Completá costos para calcular el total'}</span><strong>{dinero(formCompra.productos.reduce((total, item) => total + (Number(item.cantidad) || 0) * (Number(item.costoUnitario) || 0), 0) + (Number(formCompra.costoEnvio) || 0), formCompra.moneda)}</strong></div>
          <div className="admin-proveedor-actions"><button type="submit" disabled={guardando || !formCompra.productos.length}>{guardando ? 'Guardando…' : 'Crear orden de compra'}</button></div>
        </form>
      </section>}

      <section className="admin-purchase-history">
        <div className="admin-suppliers-heading"><div><h4>Órdenes y recepciones</h4><p>La recepción actualiza el inventario y registra cada variante en el historial de movimientos.</p></div><select value={filtroCompraProveedorId} onChange={(event) => setFiltroCompraProveedorId(event.target.value)} aria-label="Filtrar compras por proveedor"><option value="">Todos los proveedores</option>{proveedores.map((proveedor) => <option key={proveedor._id} value={proveedor._id}>{proveedor.nombre}</option>)}</select></div>
        {!comprasVisibles.length ? <p className="admin-supplier-empty">No hay compras registradas para este filtro.</p> : comprasVisibles.map((compra) => <article className="admin-purchase-card" key={compra._id}>
          <div className="admin-purchase-card-header"><div><span className="admin-supplier-code">{compra.numeroOrden}</span><h5>{compra.proveedor?.nombre || 'Proveedor'}</h5><small>Pedido: {fecha(compra.fechaPedido)}{compra.fechaEntregaEstimada ? ` · Entrega estimada: ${fecha(compra.fechaEntregaEstimada)}` : ''}{compra.numeroFactura ? ` · Factura ${compra.numeroFactura}` : ''}</small></div><span className={`admin-supplier-status status-${compra.estado}`}>{nombreEstado[compra.estado] || compra.estado}</span></div>
          <ul className="admin-purchase-order-items">{(compra.productos || []).map((item) => {
            const variante = [item.talle, item.color].filter(Boolean).join(' · ');
            return <li key={item._id}><span><strong>{item.nombreProducto || item.producto?.nombre}</strong><small>{variante || 'General'}{item.sku ? ` · SKU ${item.sku}` : ''} · {item.cantidadRecibida || 0}/{item.cantidad} recibidas</small></span><span>{dinero(item.cantidad * item.costoUnitario, compra.moneda)}</span></li>;
          })}</ul>
          <div className="admin-purchase-card-footer"><strong>{dinero(compra.total, compra.moneda)}</strong><label>Pago<select value={compra.estadoPago || 'pendiente'} onChange={(event) => cambiarPago(compra._id, event.target.value)}><option value="pendiente">Pendiente</option><option value="parcial">Parcial</option><option value="pagado">Pagado</option></select></label></div>
          {compra.observaciones && <p className="admin-supplier-notes">{compra.observaciones}</p>}
          {['pendiente', 'parcial'].includes(compra.estado) && <div className="admin-purchase-receive"><strong>Registrar unidades recibidas</strong><div>{(compra.productos || []).filter((item) => item.cantidadRecibida < item.cantidad).map((item) => <label key={item._id}>{item.nombreProducto} · {[item.talle, item.color].filter(Boolean).join(' · ') || 'General'}<input type="number" min="0" max={item.cantidad - item.cantidadRecibida} step="1" value={cantidadesRecepcion[compra._id]?.[item._id] ?? item.cantidad - item.cantidadRecibida} onChange={(event) => setCantidadesRecepcion((actual) => ({ ...actual, [compra._id]: { ...(actual[compra._id] || {}), [item._id]: event.target.value } }))} /></label>)}</div><div className="admin-proveedor-actions"><button type="button" onClick={() => recibirCompra(compra)} disabled={recibiendo[compra._id]}>{recibiendo[compra._id] ? 'Guardando recepción…' : 'Confirmar recepción'}</button>{compra.estado === 'pendiente' && <button type="button" className="eliminar" onClick={() => cancelarCompra(compra)}>Cancelar orden</button>}</div></div>}
        </article>)}
      </section>
    </div>
  );
}
