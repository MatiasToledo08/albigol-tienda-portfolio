import API_URL from './config';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';

const ETIQUETAS_ESTADO = {
  recibida: 'Recibida',
  en_revision: 'En revisión',
  esperando_cliente: 'Esperando al cliente',
  aprobada: 'Aprobada',
  rechazada: 'No aprobada',
  resuelta: 'Resuelta',
};

const ETIQUETAS_TIPO = { cambio: 'Cambio', devolucion: 'Devolución', problema: 'Problema con el pedido' };
const ETIQUETAS_MOTIVO = {
  cambio_talle: 'Cambio de talle',
  producto_danado: 'Producto con falla o daño',
  pedido_incorrecto: 'Producto o pedido incorrecto',
  no_era_lo_esperado: 'No era lo esperado',
  otro: 'Otro motivo',
};
const TRANSICIONES = {
  recibida: ['en_revision', 'esperando_cliente', 'aprobada', 'rechazada'],
  en_revision: ['esperando_cliente', 'aprobada', 'rechazada', 'resuelta'],
  esperando_cliente: ['en_revision', 'aprobada', 'rechazada'],
  aprobada: ['resuelta'],
  rechazada: [],
  resuelta: [],
};

function formularioInicial(solicitud) {
  return { estado: solicitud.estado, resolucion: solicitud.resolucion || 'sin_definir', mensajeCliente: '', notaInterna: '' };
}

export default function AdminPostventa({ token = localStorage.getItem('token') }) {
  const [solicitudes, setSolicitudes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [filtroEstado, setFiltroEstado] = useState('abiertas');
  const [filtroTexto, setFiltroTexto] = useState('');
  const [formularios, setFormularios] = useState({});
  const [guardando, setGuardando] = useState('');

  const cargarSolicitudes = useCallback(async () => {
    setCargando(true);
    try {
      const respuesta = await fetch(`${API_URL}/postventa/admin`, { headers: { Authorization: `Bearer ${token}` } });
      const datos = await respuesta.json().catch(() => []);
      if (!respuesta.ok) throw new Error(datos.mensaje || 'No se pudieron cargar las solicitudes.');
      const lista = Array.isArray(datos) ? datos : [];
      setSolicitudes(lista);
      setFormularios((actuales) => Object.fromEntries(lista.map((solicitud) => [
        solicitud._id,
        actuales[solicitud._id] || formularioInicial(solicitud),
      ])));
    } catch (error) {
      toast.error(error.message || 'No se pudieron cargar las solicitudes.');
    } finally {
      setCargando(false);
    }
  }, [token]);

  useEffect(() => { cargarSolicitudes(); }, [cargarSolicitudes]);

  const abiertas = solicitudes.filter((solicitud) => !['rechazada', 'resuelta'].includes(solicitud.estado)).length;
  const solicitudesVisibles = useMemo(() => solicitudes.filter((solicitud) => {
    const terminal = ['rechazada', 'resuelta'].includes(solicitud.estado);
    if (filtroEstado === 'abiertas' && terminal) return false;
    if (filtroEstado === 'cerradas' && !terminal) return false;
    if (filtroEstado !== 'abiertas' && filtroEstado !== 'cerradas' && solicitud.estado !== filtroEstado) return false;
    const q = filtroTexto.trim().toLocaleLowerCase('es');
    if (!q) return true;
    return [
      solicitud._id,
      solicitud.orden?._id,
      solicitud.usuario?.nombre,
      solicitud.usuario?.email,
      solicitud.producto?.nombre,
      solicitud.producto?.sku,
    ].some((valor) => String(valor || '').toLocaleLowerCase('es').includes(q));
  }), [solicitudes, filtroEstado, filtroTexto]);

  const cambiarFormulario = (id, campo, valor) => {
    setFormularios((actuales) => ({ ...actuales, [id]: { ...formularioInicial(solicitudes.find((item) => item._id === id)), ...actuales[id], [campo]: valor } }));
  };

  const guardarActualizacion = async (solicitud) => {
    const formulario = formularios[solicitud._id] || formularioInicial(solicitud);
    if (formulario.estado === 'rechazada' && formulario.mensajeCliente.trim().length < 10) {
      toast.error('Agregá una explicación para el cliente antes de cerrar la solicitud.');
      return;
    }
    if (formulario.estado === 'esperando_cliente' && formulario.mensajeCliente.trim().length < 10) {
      toast.error('Indicá qué información necesitás del cliente.');
      return;
    }
    if (['aprobada', 'resuelta'].includes(formulario.estado) && formulario.resolucion === 'sin_definir') {
      toast.error('Elegí una resolución antes de aprobar o resolver la solicitud.');
      return;
    }
    setGuardando(solicitud._id);
    try {
      const respuesta = await fetch(`${API_URL}/postventa/admin/${solicitud._id}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(formulario),
      });
      const datos = await respuesta.json().catch(() => ({}));
      if (!respuesta.ok) throw new Error(datos.mensaje || 'No se pudo guardar la actualización.');
      setSolicitudes((actuales) => actuales.map((actual) => actual._id === solicitud._id ? datos.solicitud : actual));
      setFormularios((actuales) => ({ ...actuales, [solicitud._id]: formularioInicial(datos.solicitud) }));
      toast.success(datos.correoClienteEnviado ? 'Solicitud actualizada y correo enviado.' : 'Solicitud actualizada. No se pudo enviar el correo.');
    } catch (error) {
      toast.error(error.message || 'No se pudo actualizar la solicitud.');
    } finally {
      setGuardando('');
    }
  };

  return <section className="admin-section admin-postventa">
    <div className="admin-postventa-heading">
      <div><h3>↩️ Cambios, devoluciones y reclamos</h3><p>Revisá cada solicitud, respondé al cliente y registrá la resolución.</p></div>
      <button type="button" onClick={cargarSolicitudes} disabled={cargando}>{cargando ? 'Actualizando…' : 'Actualizar'}</button>
    </div>
    <div className="admin-postventa-note">Esta bandeja registra la gestión y notifica al cliente. La acción de reembolso en Mercado Pago o el despacho de un cambio se realiza por separado.</div>
    <div className="admin-postventa-filters">
      <label>Mostrar<select value={filtroEstado} onChange={(evento) => setFiltroEstado(evento.target.value)}>
        <option value="abiertas">Abiertas ({abiertas})</option>
        <option value="cerradas">Cerradas</option>
        <option value="recibida">Recibidas</option>
        <option value="en_revision">En revisión</option>
        <option value="esperando_cliente">Esperando al cliente</option>
        <option value="aprobada">Aprobadas</option>
        <option value="rechazada">No aprobadas</option>
        <option value="resuelta">Resueltas</option>
      </select></label>
      <label>Buscar<input type="search" value={filtroTexto} onChange={(evento) => setFiltroTexto(evento.target.value)} placeholder="Cliente, pedido o producto" /></label>
    </div>
    {cargando ? <p role="status">Cargando solicitudes…</p> : solicitudesVisibles.length === 0
      ? <div className="admin-postventa-empty"><strong>No hay solicitudes para mostrar</strong><span>Cuando llegue una consulta, aparecerá en esta bandeja.</span></div>
      : <div className="admin-postventa-list">{solicitudesVisibles.map((solicitud) => {
        const formulario = formularios[solicitud._id] || formularioInicial(solicitud);
        const terminal = ['rechazada', 'resuelta'].includes(solicitud.estado);
        const estadosDisponibles = [...new Set([solicitud.estado, ...(TRANSICIONES[solicitud.estado] || [])])];
        return <article className="admin-postventa-card" key={solicitud._id}>
          <header><div><span className="admin-postventa-reference">SOLICITUD #{String(solicitud._id).slice(-8).toUpperCase()}</span><h4>{ETIQUETAS_TIPO[solicitud.tipo] || 'Solicitud de postventa'}</h4></div><span className={`postventa-estado postventa-estado-${solicitud.estado}`}>{ETIQUETAS_ESTADO[solicitud.estado] || solicitud.estado}</span></header>
          <div className="admin-postventa-customer"><strong>{solicitud.usuario?.nombre || 'Cliente'}</strong><a href={`mailto:${solicitud.usuario?.email || ''}`}>{solicitud.usuario?.email || 'Sin correo'}</a><span>Pedido #{String(solicitud.orden?._id || solicitud.orden || '').slice(-8).toUpperCase()} · {new Date(solicitud.createdAt).toLocaleString('es-AR')}</span></div>
          <div className="admin-postventa-product"><strong>{solicitud.producto?.nombre || 'Producto'}</strong><span>{[
            `Cantidad: ${solicitud.cantidad}`,
            solicitud.producto?.talle && `Talle: ${solicitud.producto.talle}`,
            solicitud.producto?.color && `Color: ${solicitud.producto.color}`,
            solicitud.producto?.sku && `SKU: ${solicitud.producto.sku}`,
            solicitud.producto?.personalizada && 'Diseño personalizado',
          ].filter(Boolean).join(' · ')}</span>
            {solicitud.producto?.detalleDiseno && <small>{solicitud.producto.detalleDiseno}</small>}
            {solicitud.producto?.integrantes?.length > 0 && <small>{solicitud.producto.integrantes.map((integrante) => `${integrante.nombre || 'Integrante'}${integrante.numero ? ` #${integrante.numero}` : ''}${integrante.talle ? ` · ${integrante.talle}` : ''}`).join(' / ')}</small>}
          </div>
          <div className="admin-postventa-description"><strong>{ETIQUETAS_MOTIVO[solicitud.motivo] || 'Motivo'}</strong><p>{solicitud.descripcion}</p></div>
          {!!solicitud.eventos?.length && <details className="admin-postventa-history"><summary>Actividad ({solicitud.eventos.length})</summary><ol>{solicitud.eventos.map((evento, indice) => <li className={evento.visibleCliente ? '' : 'interno'} key={`${evento.creadoEn || indice}-${indice}`}><span>{evento.autor === 'cliente' ? 'Cliente' : evento.autor === 'admin' ? (evento.visibleCliente ? 'Equipo ALBIGOL' : 'Nota interna') : 'Sistema'}</span><time>{new Date(evento.creadoEn).toLocaleString('es-AR')}</time><p>{evento.texto}</p></li>)}</ol></details>}
          {!terminal && <div className="admin-postventa-editor">
            <label>Estado<select value={formulario.estado} onChange={(evento) => cambiarFormulario(solicitud._id, 'estado', evento.target.value)}>{estadosDisponibles.map((estado) => <option key={estado} value={estado}>{ETIQUETAS_ESTADO[estado]}</option>)}</select></label>
            <label>Resolución<select value={formulario.resolucion} onChange={(evento) => cambiarFormulario(solicitud._id, 'resolucion', evento.target.value)}><option value="sin_definir">Aún sin definir</option><option value="cambio">Cambio</option><option value="reembolso">Reembolso</option><option value="otra">Otra</option></select></label>
            <label className="admin-postventa-wide">Mensaje para el cliente<textarea value={formulario.mensajeCliente} onChange={(evento) => cambiarFormulario(solicitud._id, 'mensajeCliente', evento.target.value)} maxLength={2000} placeholder="Se incluye en el correo de actualización." /></label>
            <label className="admin-postventa-wide">Nota interna<textarea value={formulario.notaInterna} onChange={(evento) => cambiarFormulario(solicitud._id, 'notaInterna', evento.target.value)} maxLength={2000} placeholder="Solo visible para el equipo de ALBIGOL." /></label>
            <button type="button" className="admin-postventa-save" disabled={guardando === solicitud._id} onClick={() => guardarActualizacion(solicitud)}>{guardando === solicitud._id ? 'Guardando…' : 'Guardar actualización'}</button>
          </div>}
          {terminal && <div className="admin-postventa-closed">Resolución: <strong>{solicitud.resolucion === 'cambio' ? 'Cambio' : solicitud.resolucion === 'reembolso' ? 'Reembolso' : solicitud.resolucion === 'otra' ? 'Otra solución' : 'Sin definir'}</strong></div>}
        </article>;
      })}</div>}
  </section>;
}
