import API_URL from './config';
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from 'react-router-dom';
import { toast } from "react-toastify";
import DireccionEnvioCampos, { DIRECCION_ENVIO_VACIA } from './DireccionEnvio';
import ImagenAmpliable from './ImagenAmpliable';
import { obtenerConfiguracion3DPedido } from './configuracion3DPedido';
import GaleriaUniformes3DPedido from './GaleriaUniformes3DPedido';

const formatearPrecio = (valor) => new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 2,
}).format(Number(valor) || 0);

const redondearPrecio = (valor) => Math.round((Number(valor) + Number.EPSILON) * 100) / 100;

const factorDescuentoOrden = (orden) => Math.max(0.01, 1 - (Number(orden.descuentoAplicado) || 0) / 100);

const obtenerPrecioUnidad = (item, orden, totalLinea) => {
  if (item.precioBaseUnitario !== undefined && item.precioBaseUnitario !== null) return Number(item.precioBaseUnitario) || 0;
  if (item.precioUnitario !== undefined && item.precioUnitario !== null) {
    return redondearPrecio(Number(item.precioUnitario) / factorDescuentoOrden(orden));
  }
  const cantidad = Math.max(1, Number(item.cantidad) || 1);
  return totalLinea === null ? null : totalLinea / cantidad;
};

const obtenerTotalLinea = (item, orden) => {
  const cantidad = Math.max(1, Number(item.cantidad) || 1);
  if (item.esPersonalizada
    && item.precioBaseUnitario == null
    && item.precioUnitario == null
    && item.precioCalculado !== null
    && item.precioCalculado !== undefined) {
    return redondearPrecio(Number(item.precioCalculado) / factorDescuentoOrden(orden));
  }
  const precioUnitario = item.precioBaseUnitario
    ?? (item.precioUnitario !== undefined && item.precioUnitario !== null
      ? Number(item.precioUnitario) / factorDescuentoOrden(orden)
      : item.camiseta?.precio);
  return precioUnitario === undefined || precioUnitario === null
    ? null
    : redondearPrecio((Number(precioUnitario) || 0) * cantidad);
};

const obtenerSubtotalOrden = (orden) => {
  if (orden.subtotal !== undefined && orden.subtotal !== null) return Number(orden.subtotal) || 0;
  if (Number(orden.descuentoMonto) > 0) {
    return (Number(orden.total) || 0) + (Number(orden.descuentoMonto) || 0);
  }
  const descuento = Number(orden.descuentoAplicado) || 0;
  return descuento > 0 && descuento < 100
    ? (Number(orden.total) || 0) / (1 - descuento / 100)
    : Number(orden.total) || 0;
};

const obtenerAhorroOrden = (orden) => Number(orden.descuentoMonto) > 0
  ? Number(orden.descuentoMonto)
  : Math.max(0, obtenerSubtotalOrden(orden) - (Number(orden.total) || 0));

const obtenerEstadoPago = (orden) => {
  if (orden.paymentStatus === 'refunded') return 'Reintegrado';
  if (orden.paymentStatus === 'approved' || orden.paymentId) return 'Pago aprobado';
  if (orden.paymentStatus === 'rejected') return 'Pago rechazado';
  return 'Pago pendiente';
};

const obtenerClaseEstadoPago = (orden) => {
  if (['refunded', 'rejected', 'pending'].includes(orden.paymentStatus)) return orden.paymentStatus;
  return orden.paymentStatus === 'approved' || orden.paymentId ? 'approved' : 'unknown';
};

const Perfil = ({ usuario, setUsuario }) => {
  const [password, setPassword] = useState("");
  const [fotoPerfil, setFotoPerfil] = useState("");
  const [preview, setPreview] = useState("");     // 👀 vista previa inmediata
  const [direccionEnvio, setDireccionEnvio] = useState(DIRECCION_ENVIO_VACIA);
  const [ordenes, setOrdenes] = useState([]);     // 🧾 “Mis compras”
  const [recompensas, setRecompensas] = useState(null);
  const [cargando, setCargando] = useState(true);

  const copiarCupon = async (codigo) => {
    try {
      await navigator.clipboard.writeText(codigo);
      toast.success('Código copiado. Aplicalo en el carrito.');
    } catch {
      toast.info(`Tu código es ${codigo}. Podés seleccionarlo y copiarlo.`);
    }
  };

  useEffect(() => {
    const cargar = async () => {
      try {
        const token = localStorage.getItem("token");

        // 1) Traer perfil
        const resPerfil = await axios.get(`${API_URL}/perfil`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        // Actualiza usuario global (nombre/email/foto)
        setUsuario((prev) => ({
          ...prev,
          nombre: resPerfil.data.nombre ?? prev?.nombre,
          email: resPerfil.data.email,
          foto: resPerfil.data.foto,
          direccionEnvio: resPerfil.data.direccionEnvio ?? prev?.direccionEnvio,
        }));

        setFotoPerfil(resPerfil.data.foto || "");
        setPreview(resPerfil.data.foto || "");
        setDireccionEnvio({ ...DIRECCION_ENVIO_VACIA, ...(resPerfil.data.direccionEnvio || {}) });

        // 2) Traer historial de compras
        const resOrdenes = await axios.get(`${API_URL}/ordenes`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setOrdenes(resOrdenes.data || []);
        try {
          const resRecompensas = await axios.get(`${API_URL}/cupones/recompensas/mi-progreso`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          setRecompensas(resRecompensas.data);
        } catch (errorRecompensas) {
          console.error('No se pudo cargar el progreso de recompensas:', errorRecompensas);
        }
      } catch (e) {
        console.error("Error cargando perfil/ordenes:", e);
        toast.error("No se pudo cargar el perfil");
      } finally {
        setCargando(false);
      }
    };

    cargar();
  }, [setUsuario]);

  useEffect(() => {
    const actualizarOrdenes = async () => {
      try {
        const respuesta = await axios.get(`${API_URL}/ordenes`, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` },
        });
        setOrdenes(respuesta.data || []);
      } catch (error) {
        console.error('No se pudo actualizar el estado de los pedidos:', error);
      }
    };
    window.addEventListener('historialPedidosActualizado', actualizarOrdenes);
    return () => window.removeEventListener('historialPedidosActualizado', actualizarOrdenes);
  }, []);

  // Subida de foto con vista previa instantánea
  const onSelectFoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Vista previa local
    const localURL = URL.createObjectURL(file);
    setPreview(localURL);

    // Subir al backend
    try {
      const token = localStorage.getItem("token");
      const formData = new FormData();
      formData.append("foto", file);

      const res = await axios.post(`${API_URL}/subir-foto`, formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "multipart/form-data",
        },
      });

      // Guardamos URL servida por el backend
      setFotoPerfil(res.data.url);
      setUsuario((prev) => ({ ...prev, foto: res.data.url })); // refleja en el header
      toast.success("Imagen actualizada correctamente.");
    } catch (err) {
      console.error(err);
      toast.error("No se pudo subir la imagen.");
      // Si falló, volvemos a la foto anterior
      setPreview(usuario?.foto || "");
    }
  };

  const actualizarPerfil = async () => {
    try {
      const token = localStorage.getItem("token");
      const payload = {
        nombre: usuario.nombre,
        email: usuario.email,
        password,
        foto: fotoPerfil,
      };
      if (Object.values(direccionEnvio).some((valor) => String(valor || '').trim())) payload.direccionEnvio = direccionEnvio;

      const res = await axios.put(`${API_URL}/perfil`, payload, {
        headers: { Authorization: `Bearer ${token}` },
      });

      // Refrescamos datos globales
      setUsuario((prev) => ({
        ...prev,
        email: res.data.usuario?.email ?? prev.email,
        nombre: res.data.usuario?.nombre ?? prev.nombre,
        foto: res.data.usuario?.foto ?? prev.foto,
        direccionEnvio: res.data.usuario?.direccionEnvio ?? prev.direccionEnvio,
      }));
      if (res.data.usuario) localStorage.setItem('usuario', JSON.stringify({ ...usuario, ...res.data.usuario }));

      setPassword("");
      toast.success("Perfil actualizado.");
    } catch (e) {
      console.error(e);
      toast.error("No se pudo actualizar el perfil.");
    }
  };

  if (cargando) {
    return (
      <div className="perfil-container">
        <p>Cargando perfil...</p>
      </div>
    );
  }

  return (
    <div className="perfil-container">
      <h2 style={{ textAlign: "center", color: "white" }}>👤 Mi Perfil</h2>

      {/* Avatar */}
      <div className="perfil-avatar">
        <img
          src={preview || usuario?.foto || "/avatar-placeholder.png"}
          alt="Foto de perfil"
          style={{ width: 120, height: 120, borderRadius: "50%", objectFit: "cover", border: "2px solid #00bfff" }}
        />
      </div>

      {/* Datos del usuario */}
      <div className="perfil-form">
        <label style={{ color: "white" }}>Nombre:</label>
        <input
  type="text"
  value={usuario?.nombre || ""}
  onChange={(e) => setUsuario((prev) => ({ ...prev, nombre: e.target.value }))}
/>

        <label style={{ color: "white" }}>Email:</label>
        <input
          type="email"
          value={usuario?.email || ""}
          onChange={(e) => setUsuario((prev) => ({ ...prev, email: e.target.value }))}
        />

        <label style={{ color: "white" }}>Nueva contraseña:</label>
        <input type="password" value={password} minLength={8} onChange={(e) => setPassword(e.target.value)} />

        <label style={{ color: "white" }}>Foto de perfil:</label>
        <input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={onSelectFoto} />

        <div className="profile-shipping-address-heading">
          <h3>Dirección para envíos</h3>
          <p>Guardala en tu cuenta para encontrarla lista cuando compres.</p>
        </div>
        <DireccionEnvioCampos
          direccion={direccionEnvio}
          onChange={setDireccionEnvio}
          idPrefix="perfil-direccion"
        />

        <button onClick={actualizarPerfil} style={{ marginTop: 12 }}>Actualizar perfil y dirección</button>
      </div>

      {recompensas && (
        <section className="perfil-recompensas" aria-labelledby="perfil-recompensas-title">
          <div className="perfil-recompensas-heading">
            <span className="section-eyebrow">BENEFICIOS ALBIGOL</span>
            <h3 id="perfil-recompensas-title">Recompensas por volver</h3>
            {recompensas.activo ? (
              <>
                <p>Sumá {recompensas.comprasNecesarias} compras aprobadas y recibí un cupón del {recompensas.descuento}%.</p>
                <div className="perfil-recompensas-progress-copy"><span>{recompensas.progreso} de {recompensas.comprasNecesarias} compras para tu próximo premio</span><strong>{recompensas.comprasRestantes === 1 ? 'Falta 1' : `Faltan ${recompensas.comprasRestantes}`}</strong></div>
                <progress value={recompensas.progreso} max={recompensas.comprasNecesarias} aria-label={`${recompensas.progreso} de ${recompensas.comprasNecesarias} compras aprobadas`} />
                <small>Solo cuentan las compras con pago aprobado realizadas desde que comenzó el programa.</small>
              </>
            ) : <p>El programa está pausado por el momento. Tus cupones ya obtenidos siguen disponibles.</p>}
          </div>

          {recompensas.cupones?.length > 0 && (
            <div className="perfil-recompensas-cupones">
              <h4>Tus cupones de recompensa</h4>
              {recompensas.cupones.map((cupon) => {
                const vencido = cupon.fechaExpiracion && new Date(cupon.fechaExpiracion) < new Date();
                const disponible = cupon.activo && !cupon.canjeadaEn && !vencido;
                return (
                  <article className={`perfil-recompensa-cupon ${disponible ? 'disponible' : ''}`} key={cupon._id}>
                    <div><code>{cupon.codigo}</code><span>{cupon.descuento}% de descuento</span></div>
                    <small>{cupon.canjeadaEn ? 'Ya utilizado' : disponible ? `Vence el ${new Date(cupon.fechaExpiracion).toLocaleDateString('es-AR')}` : 'Vencido o inactivo'}</small>
                    {disponible && <button type="button" onClick={() => copiarCupon(cupon.codigo)}>Copiar código</button>}
                  </article>
                );
              })}
              <Link to="/carrito" className="perfil-recompensas-link">Ir al carrito</Link>
            </div>
          )}
        </section>
      )}

      {/* Mis compras */}
      <section className="perfil-compras" aria-labelledby="perfil-compras-title">
        <div className="perfil-compras-heading">
          <div>
            <span className="section-eyebrow">TU ACTIVIDAD</span>
            <h3 id="perfil-compras-title">🧾 Mis compras</h3>
            <p>Revisá el detalle y el estado de tus pedidos.</p>
          </div>
          {ordenes.length > 0 && <span className="perfil-compras-count">{ordenes.length} {ordenes.length === 1 ? 'compra' : 'compras'}</span>}
        </div>
        {ordenes.length === 0 ? (
          <div className="perfil-compras-vacio">
            <span aria-hidden="true">🛍️</span>
            <strong>Todavía no tenés compras</strong>
            <p>Cuando hagas tu primer pedido, vas a poder consultar acá todos sus detalles.</p>
            <Link to="/" className="perfil-compras-link">Explorar productos</Link>
          </div>
        ) : (
          <div className="perfil-ordenes">
            {ordenes.map((ord) => {
              const fechaOrden = new Date(ord.fecha || ord.createdAt || Date.now());
              const fechaValida = Number.isNaN(fechaOrden.getTime()) ? new Date() : fechaOrden;
              return (
              <article key={ord._id} className="perfil-orden-card">
                <header className="perfil-orden-header">
                  <div className="perfil-orden-identidad">
                    <span className="perfil-orden-etiqueta">PEDIDO</span>
                    <strong>#{String(ord._id || '').slice(-8).toUpperCase()}</strong>
                    <time dateTime={fechaValida.toISOString()}>
                      {fechaValida.toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' })}
                    </time>
                  </div>
                  <div className="perfil-orden-estados">
                    <span className={`perfil-orden-badge pago-${obtenerClaseEstadoPago(ord)}`}>{obtenerEstadoPago(ord)}</span>
                    <span className={`perfil-orden-badge entrega-${String(ord.estado || 'Pendiente').toLowerCase()}`}>{ord.estado || 'Pendiente'}</span>
                  </div>
                </header>

                <div className="perfil-orden-productos">
                  {ord.productos?.map((item, idx) => {
                    const imagen = item.imagenProducto || item.personalizacion?.imagenUniforme3D || item.detallesCustom?.[0]?.imagenUniforme3D || item.camiseta?.imagen || item.detallesCustom?.[0]?.imagenFrente || item.personalizacion?.imagenFrente || item.personalizacion?.imagenBase64;
                    const nombre = item.nombreProducto || item.camiseta?.nombre || `Camiseta personalizada (${item.personalizacion?.modeloBase || 'Equipo'})`;
                    const cantidad = Math.max(1, Number(item.cantidad) || 1);
                    const totalLinea = obtenerTotalLinea(item, ord);
                    const precioUnidad = obtenerPrecioUnidad(item, ord, totalLinea);
                    const marca = item.marcaProducto || item.camiseta?.marca;
                    const equipo = item.equipoProducto || item.camiseta?.equipo;
                    const estampados = (item.detallesCustom || []).map((detalle) => [detalle.nombre, detalle.numero ? `#${detalle.numero}` : ''].filter(Boolean).join(' ')).filter(Boolean);

                    return (
                      <div key={idx} className={`perfil-orden-producto ${item.esPersonalizada ? 'es-personalizada' : ''}`}>
                        {imagen ? <ImagenAmpliable src={imagen} alt={nombre} className="perfil-orden-imagen-trigger" configuracion3D={obtenerConfiguracion3DPedido(item, item.detallesCustom?.[0])} /> : <div className="perfil-orden-imagen-vacia" aria-hidden="true">🏅</div>}
                        <div className="perfil-orden-producto-info">
                          <strong>{nombre}</strong>
                          {(marca || equipo) && <span>{[marca, equipo].filter(Boolean).join(' · ')}</span>}
                          <div className="perfil-orden-producto-meta">
                            {item.talle && <span>Talle {item.talle}</span>}
                            <span>{cantidad} {cantidad === 1 ? 'unidad' : 'unidades'}</span>
                            {item.esPersonalizada && <span>Personalizada</span>}
                          </div>
                          {estampados.length > 0 && <small className="perfil-orden-estampados">Estampado: {estampados.join(' · ')}</small>}
                          {precioUnidad !== null && <small className="perfil-orden-precio-unidad">{formatearPrecio(precioUnidad)} c/u</small>}
                          <GaleriaUniformes3DPedido item={item} />
                        </div>
                        {totalLinea !== null && <strong className="perfil-orden-precio-linea">{formatearPrecio(totalLinea)}</strong>}
                      </div>
                    );
                  })}
                </div>

                <footer className="perfil-orden-resumen">
                  <div className="perfil-orden-desglose">
                    <div><span>Subtotal</span><strong>{formatearPrecio(obtenerSubtotalOrden(ord))}</strong></div>
                    {(Number(ord.descuentoMonto) > 0 || Number(ord.descuentoAplicado) > 0 || ord.codigoCupon) && (
                      <div className="perfil-orden-descuento">
                        <span>
                          {ord.codigoCupon ? <>Cupón <code>{ord.codigoCupon}</code></> : 'Descuento aplicado'}
                          {Number(ord.descuentoAplicado) > 0 && ` · ${ord.descuentoAplicado}%`}
                        </span>
                        <strong>−{formatearPrecio(obtenerAhorroOrden(ord))}</strong>
                      </div>
                    )}
                    <div><span>Envío</span><strong>{Number(ord.costoEnvio || 0) === 0 ? 'Sin cargo' : formatearPrecio(ord.costoEnvio)}</strong></div>
                  </div>
                  <div className="perfil-orden-total">
                    <span>{ord.paymentStatus === 'refunded' ? 'Total de la compra' : 'Total pagado'}</span>
                    <strong>{formatearPrecio(ord.total)}</strong>
                  </div>
                </footer>
                {ord.incidenciaStock && <p className="perfil-orden-incidencia" role="status">{ord.incidenciaStock}</p>}
              </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export default Perfil;
