import API_URL from './config';
import React, { useEffect, useState } from "react";
import { useNavigate } from 'react-router-dom';
import { toast } from "react-toastify";
import ImagenAmpliable from './ImagenAmpliable';
import { obtenerConfiguracion3DPedido } from './configuracion3DPedido';
import GaleriaUniformes3DPedido from './GaleriaUniformes3DPedido';

function Historial() {
  const [ordenes, setOrdenes] = useState([]);
  const [solicitudesPostventa, setSolicitudesPostventa] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [agregandoDiseno, setAgregandoDiseno] = useState('');
  const [formularioAbierto, setFormularioAbierto] = useState('');
  const [formularioSolicitud, setFormularioSolicitud] = useState({ tipo: 'devolucion', motivo: 'otro', cantidad: '1', descripcion: '' });
  const [enviandoSolicitud, setEnviandoSolicitud] = useState(false);
  const [mensajesAdicionales, setMensajesAdicionales] = useState({});
  const [enviandoMensaje, setEnviandoMensaje] = useState('');
  const navigate = useNavigate();
  const token = localStorage.getItem("token");

  const volverAComprar = async (orden, item, clave) => {
    const detallesCustom = Array.isArray(item.detallesCustom) ? item.detallesCustom : [];
    if (!detallesCustom.length) {
      toast.error('Este pedido no tiene guardados los detalles del diseño.');
      return;
    }
    const prendasGuardadas = item.personalizacion?.equipacion?.prendasPersonalizadas;
    const prendasPersonalizadas = Array.isArray(prendasGuardadas) ? prendasGuardadas : [];
    setAgregandoDiseno(clave);
    try {
      const respuesta = await fetch(`${API_URL}/carrito/agregar-personalizado`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          talle: item.talle || 'Personalizado',
          nombrePedido: item.nombrePedido || orden.nombrePedido || 'Pedido personalizado',
          personalizacion: item.personalizacion || {},
          detallesCustom,
          incluyeSponsors: Boolean(item.incluyeSponsors),
          prendasPersonalizadas,
        }),
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) throw new Error(datos.mensaje || 'No se pudo volver a agregar el diseño.');
      toast.success('Diseño agregado al carrito con el precio vigente.');
      navigate('/carrito');
    } catch (error) {
      toast.error(error.message || 'No se pudo volver a agregar el diseño al carrito.');
    } finally {
      setAgregandoDiseno('');
    }
  };

  const enviarSolicitudPostventa = async (evento, orden, item, clave) => {
    evento.preventDefault();
    if (!String(item._id || '').match(/^[a-f\d]{24}$/i)) {
      toast.error('No pudimos identificar el producto de esta compra.');
      return;
    }
    setEnviandoSolicitud(true);
    try {
      const respuesta = await fetch(`${API_URL}/postventa`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ordenId: orden._id,
          itemOrdenId: item._id,
          tipo: formularioSolicitud.tipo,
          motivo: formularioSolicitud.motivo,
          cantidad: Number(formularioSolicitud.cantidad),
          descripcion: formularioSolicitud.descripcion,
        }),
      });
      const datos = await respuesta.json().catch(() => ({}));
      if (!respuesta.ok) throw new Error(datos.mensaje || 'No se pudo registrar la solicitud.');
      setSolicitudesPostventa((actuales) => [datos.solicitud, ...actuales]);
      setFormularioAbierto('');
      setFormularioSolicitud({ tipo: 'devolucion', motivo: 'otro', cantidad: '1', descripcion: '' });
      if (datos.correoClienteEnviado) toast.success('Solicitud registrada. Te enviamos el detalle por correo.');
      else toast.success('Solicitud registrada. Podés seguirla desde esta compra.');
    } catch (error) {
      toast.error(error.message || 'No se pudo registrar la solicitud.');
    } finally {
      setEnviandoSolicitud(false);
    }
  };

  const enviarInformacionPostventa = async (evento, solicitud) => {
    evento.preventDefault();
    const mensaje = String(mensajesAdicionales[solicitud._id] || '').trim();
    if (mensaje.length < 10) {
      toast.error('Agregá al menos 10 caracteres para enviar la información.');
      return;
    }
    setEnviandoMensaje(solicitud._id);
    try {
      const respuesta = await fetch(`${API_URL}/postventa/mis-solicitudes/${solicitud._id}/mensajes`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ mensaje }),
      });
      const datos = await respuesta.json().catch(() => ({}));
      if (!respuesta.ok) throw new Error(datos.mensaje || 'No se pudo enviar la información.');
      setSolicitudesPostventa((actuales) => actuales.map((actual) => actual._id === solicitud._id ? datos.solicitud : actual));
      setMensajesAdicionales((actuales) => ({ ...actuales, [solicitud._id]: '' }));
      toast.success('La información se agregó a tu solicitud.');
    } catch (error) {
      toast.error(error.message || 'No se pudo enviar la información.');
    } finally {
      setEnviandoMensaje('');
    }
  };

  useEffect(() => {
    Promise.all([
      fetch(`${API_URL}/ordenes`, { headers: { Authorization: `Bearer ${token}` } }),
      fetch(`${API_URL}/postventa/mis-solicitudes`, { headers: { Authorization: `Bearer ${token}` } }),
    ])
      .then(async ([respuestaOrdenes, respuestaPostventa]) => {
        if (!respuestaOrdenes.ok) throw new Error('No se pudo cargar el historial de compras.');
        const [datosOrdenes, datosPostventa] = await Promise.all([
          respuestaOrdenes.json(),
          respuestaPostventa.ok ? respuestaPostventa.json() : Promise.resolve([]),
        ]);
        setOrdenes(Array.isArray(datosOrdenes) ? datosOrdenes : []);
        setSolicitudesPostventa(Array.isArray(datosPostventa) ? datosPostventa : []);
      })
      .catch((err) => {
        console.error('Error al cargar el historial:', err);
        toast.error(err.message || 'No se pudo cargar el historial de compras.');
      })
      .finally(() => setCargando(false));
  }, [token]);

  useEffect(() => {
    const actualizarPostventa = async () => {
      try {
        const respuesta = await fetch(`${API_URL}/postventa/mis-solicitudes`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!respuesta.ok) return;
        const datos = await respuesta.json();
        setSolicitudesPostventa(Array.isArray(datos) ? datos : []);
      } catch (error) {
        console.error('No se pudo actualizar el estado de postventa:', error);
      }
    };
    window.addEventListener('historialPostventaActualizado', actualizarPostventa);
    return () => window.removeEventListener('historialPostventaActualizado', actualizarPostventa);
  }, [token]);

  if (cargando) return <p className="cargando">Cargando historial...</p>;

  if (ordenes.length === 0)
    return <p className="sin-compras">No realizaste compras todavía.</p>;

  return (
    <div className="compras-container">
      <h2>🧾 Historial de Compras</h2>

      {ordenes.map((orden, i) => (
          <div key={orden._id || i} className="orden-card">
          {/* ENCABEZADO */}
          <div className="orden-header">
            <p className="numero-orden">Orden #{orden._id}</p>
            <p className="fecha-compra">
              📅 {new Date(orden.fecha).toLocaleDateString()} –{" "}
              {new Date(orden.fecha).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
            <span
              className={`estado-badge ${
                orden.estado?.toLowerCase() || "pendiente"
              }`}
            >
              {orden.estado || "Pendiente"}
            </span>
          </div>
          <p className="estado-pago">
            Pago: {orden.paymentStatus === 'refunded' ? 'Reintegrado' : orden.paymentStatus === 'approved' || orden.paymentId ? 'Aprobado' : 'A confirmar'}
          </p>
          {orden.incidenciaStock && <p role="alert" className="incidencia-stock">{orden.incidenciaStock}</p>}

          {/* PRODUCTOS */}
          <div className="productos-lista">
          {orden.productos.map((item, j) => {
            const claveProducto = `${orden._id || i}:${item._id || j}`;
            const solicitudesProducto = solicitudesPostventa
              .filter((solicitud) => String(solicitud.orden) === String(orden._id) && String(solicitud.itemOrdenId) === String(item._id))
              .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
            const tieneSolicitudAbierta = solicitudesProducto.some((solicitud) => !['rechazada', 'resuelta'].includes(solicitud.estado));
            const formularioDeEsteProducto = formularioAbierto === claveProducto;
            const puedeSolicitarPostventa = orden.paymentStatus === 'approved' && !tieneSolicitudAbierta;
            const imagen = item.imagenProducto
              || item.personalizacion?.imagenUniforme3D
              || item.detallesCustom?.[0]?.imagenUniforme3D
              || item.camiseta?.imagen
              || item.detallesCustom?.[0]?.imagenFrente
              || item.personalizacion?.imagenFrente
              || item.personalizacion?.imagenBase64
              || '';
            const nombre = item.nombreProducto
              || item.camiseta?.nombre
              || `Camiseta personalizada (${item.personalizacion?.modeloBase || 'Equipo'})`;
            const precio = item.precioCalculado
              ?? (item.precioUnitario !== undefined ? item.precioUnitario * (item.cantidad || 1)
                : (item.camiseta?.precio ? item.camiseta.precio * (item.cantidad || 1) : null));

            return (
              <div key={j} className="producto-item">
                <ImagenAmpliable src={imagen || '/logo.png'} alt={nombre} className="historial-image-trigger" configuracion3D={obtenerConfiguracion3DPedido(item, item.detallesCustom?.[0])} />
                <div className="info">
                  <strong>{nombre}</strong>
                  {item.talle && <p>Talle / variante: {item.talle}</p>}
                  {item.color && <p>Color: {item.color}</p>}
                  {item.sku && <p>SKU: {item.sku}</p>}
                  <p>Cantidad: {item.cantidad}</p>
                  <p className="precio">
                    {precio !== null ? `$${precio.toLocaleString('es-AR')}` : '—'}
                  </p>
                  {item.esPersonalizada && <button type="button" className="historial-reorder-button" disabled={agregandoDiseno === claveProducto} onClick={() => volverAComprar(orden, item, claveProducto)}>
                    {agregandoDiseno === claveProducto ? 'Agregando al carrito…' : 'Volver a comprar este diseño'}
                  </button>}
                  {orden.paymentStatus === 'approved' && <section className="postventa-producto" aria-label={`Cambios y devoluciones de ${nombre}`}>
                    {solicitudesProducto.map((solicitudPostventa) => <div className="postventa-solicitud-resumen" key={solicitudPostventa._id}>
                      <div><strong>Solicitud #{String(solicitudPostventa._id).slice(-8).toUpperCase()}</strong><span className={`postventa-estado postventa-estado-${solicitudPostventa.estado}`}>{String(solicitudPostventa.estado || '').replace(/_/g, ' ')}</span></div>
                      <small>{new Date(solicitudPostventa.updatedAt || solicitudPostventa.createdAt).toLocaleString('es-AR')} · {solicitudPostventa.tipo === 'cambio' ? 'Cambio' : solicitudPostventa.tipo === 'devolucion' ? 'Devolución' : 'Problema con el pedido'}</small>
                      {solicitudPostventa.eventos?.filter((evento) => evento.visibleCliente).slice(-3).map((evento, indice) => <p className="postventa-evento-cliente" key={`${evento.creadoEn || indice}-${indice}`}>{evento.texto}</p>)}
                      {solicitudPostventa.estado === 'esperando_cliente' && <form className="postventa-mensaje-form" onSubmit={(evento) => enviarInformacionPostventa(evento, solicitudPostventa)}>
                        <label>El equipo necesita información adicional<textarea value={mensajesAdicionales[solicitudPostventa._id] || ''} onChange={(evento) => setMensajesAdicionales((actuales) => ({ ...actuales, [solicitudPostventa._id]: evento.target.value }))} minLength={10} maxLength={2000} required /></label>
                        <button type="submit" disabled={enviandoMensaje === solicitudPostventa._id}>{enviandoMensaje === solicitudPostventa._id ? 'Enviando…' : 'Enviar información'}</button>
                      </form>}
                    </div>)}
                    {puedeSolicitarPostventa && <button type="button" className="postventa-abrir-formulario" onClick={() => {
                      setFormularioAbierto(formularioDeEsteProducto ? '' : claveProducto);
                      setFormularioSolicitud({ tipo: 'devolucion', motivo: 'otro', cantidad: '1', descripcion: '' });
                    }}>{solicitudesProducto.length ? 'Crear otra solicitud' : 'Solicitar cambio, devolución o ayuda'}</button>}
                    {formularioDeEsteProducto && <form className="postventa-formulario" onSubmit={(evento) => enviarSolicitudPostventa(evento, orden, item, claveProducto)}>
                      <h4>Solicitar ayuda con este producto</h4>
                      <label>¿Qué necesitás?
                        <select value={formularioSolicitud.tipo} onChange={(evento) => setFormularioSolicitud((actual) => ({ ...actual, tipo: evento.target.value }))}>
                          <option value="cambio">Solicitar un cambio</option>
                          <option value="devolucion">Consultar por una devolución</option>
                          <option value="problema">Informar un problema con el pedido</option>
                        </select>
                      </label>
                      <label>Motivo
                        <select value={formularioSolicitud.motivo} onChange={(evento) => setFormularioSolicitud((actual) => ({ ...actual, motivo: evento.target.value }))}>
                          <option value="cambio_talle">Cambio de talle</option>
                          <option value="producto_danado">Producto con falla o daño</option>
                          <option value="pedido_incorrecto">Producto o pedido incorrecto</option>
                          <option value="no_era_lo_esperado">No era lo esperado</option>
                          <option value="otro">Otro motivo</option>
                        </select>
                      </label>
                      <label>Cantidad
                        <input type="number" min="1" max={Math.max(1, Number(item.cantidad) || 1)} value={formularioSolicitud.cantidad} onChange={(evento) => setFormularioSolicitud((actual) => ({ ...actual, cantidad: evento.target.value }))} required />
                      </label>
                      <label>Contanos qué pasó<textarea value={formularioSolicitud.descripcion} onChange={(evento) => setFormularioSolicitud((actual) => ({ ...actual, descripcion: evento.target.value }))} minLength={10} maxLength={2000} placeholder="Incluí los detalles que ayuden a revisar tu solicitud." required /></label>
                      <p>Al enviar, la solicitud queda pendiente de revisión. El envío no confirma por sí solo un cambio ni un reembolso.</p>
                      <div><button type="submit" disabled={enviandoSolicitud}>{enviandoSolicitud ? 'Enviando solicitud…' : 'Enviar solicitud'}</button><button type="button" className="postventa-cancelar" onClick={() => setFormularioAbierto('')} disabled={enviandoSolicitud}>Cancelar</button></div>
                    </form>}
                  </section>}
                  <GaleriaUniformes3DPedido item={item} />
                </div>
              </div>
            );
          })}
          </div>

          {/* CUPÓN Y TOTAL */}
          <div className="detalle-compra">
            {orden.codigoCupon && (
              <p className="cupon-info">
                🎟️ Cupón aplicado:{" "}
                <strong>{orden.codigoCupon}</strong> –{" "}
                {orden.descuentoAplicado}% de descuento
              </p>
            )}

            <p className="total-compra">
              💰 Total pagado:{" "}
              <strong>
                ${orden.total?.toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                })}
              </strong>
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

export default Historial;
