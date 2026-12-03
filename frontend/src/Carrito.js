import API_URL from './config';
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { programarToastCompra } from './notificaciones';
import DireccionEnvioCampos, { DIRECCION_ENVIO_VACIA } from './DireccionEnvio';
import CotizadorEnvios from './CotizadorEnvios';
import ImagenAmpliable from './ImagenAmpliable';
import { obtenerConfiguracion3DPedido } from './configuracion3DPedido';

const confirmacionesEnCurso = new Set();

function textoDireccion(valor) {
  return String(valor || '').trim().replace(/\s+/g, ' ');
}

function crearClaveDestino(direccion = {}) {
  return JSON.stringify({
    calle: textoDireccion(direccion.calle),
    numero: textoDireccion(direccion.numero),
    pisoDepartamento: textoDireccion(direccion.pisoDepartamento),
    departamento: textoDireccion(direccion.departamento),
    localidad: textoDireccion(direccion.localidad),
    provincia: textoDireccion(direccion.provincia),
    codigoPostal: String(direccion.codigoPostal || '').toUpperCase().replace(/[\s-]/g, ''),
  });
}

function crearClaveDireccionCompleta(direccion = {}) {
  return JSON.stringify({
    destino: crearClaveDestino(direccion),
    telefono: textoDireccion(direccion.telefono),
    referencias: textoDireccion(direccion.referencias),
  });
}

export default function Carrito() {
  const navigate = useNavigate();
  const [productos, setProductos] = useState([]);
  const [seleccionJugadores, setSeleccionJugadores] = useState({});
  const [cargandoPago, setCargandoPago] = useState(false);
  const [esperandoConfirmacion, setEsperandoConfirmacion] = useState(false);
  const [codigoCupon, setCodigoCupon] = useState('');
  const [cuponAplicado, setCuponAplicado] = useState(null);
  const [direccionEnvio, setDireccionEnvio] = useState(DIRECCION_ENVIO_VACIA);
  const [direccionGuardada, setDireccionGuardada] = useState(false);
  const [guardandoDireccion, setGuardandoDireccion] = useState(false);
  const [cotizacionEnvio, setCotizacionEnvio] = useState(null);
  const confirmacionActiva = useRef(false);

  useEffect(() => {
    obtenerCarrito();
    cargarDireccionEnvio();
    const externalReference = sessionStorage.getItem('checkoutExternalReference');
    const token = localStorage.getItem('token');
    if (externalReference && token && !confirmacionActiva.current) {
      confirmacionActiva.current = true;
      setEsperandoConfirmacion(true);
      void esperarConfirmacionPago(externalReference, null, token);
    }
  }, []);

  const codigoPostalNormalizado = String(direccionEnvio.codigoPostal || '').toUpperCase().replace(/[\s-]/g, '');
  const claveDestinoEnvio = crearClaveDestino(direccionEnvio);
  const actualizarDireccionDesdeFormulario = (actualizar) => {
    const direccionActualizada = typeof actualizar === 'function' ? actualizar(direccionEnvio) : actualizar;
    if (crearClaveDireccionCompleta(direccionActualizada) !== crearClaveDireccionCompleta(direccionEnvio)) {
      setDireccionGuardada(false);
    }
    if (crearClaveDestino(direccionActualizada) !== claveDestinoEnvio) setCotizacionEnvio(null);
    setDireccionEnvio(direccionActualizada);
  };

  const cargarDireccionEnvio = async () => {
    try {
      const respuesta = await fetch(`${API_URL}/perfil`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` },
      });
      if (!respuesta.ok) return;
      const perfil = await respuesta.json();
      const direccion = { ...DIRECCION_ENVIO_VACIA, ...(perfil.direccionEnvio || {}) };
      setDireccionEnvio(direccion);
      setDireccionGuardada(Boolean(direccion.calle && direccion.numero && direccion.localidad && direccion.provincia && direccion.codigoPostal));
    } catch (error) {
      console.error('No se pudo cargar la dirección de envío:', error);
    }
  };

  const guardarDireccionEnvio = async () => {
    setGuardandoDireccion(true);
    try {
      const respuesta = await fetch(`${API_URL}/perfil`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token') || ''}` },
        body: JSON.stringify({ direccionEnvio }),
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) throw new Error(datos.mensaje || 'No se pudo guardar la dirección.');
      setDireccionEnvio({ ...DIRECCION_ENVIO_VACIA, ...(datos.usuario?.direccionEnvio || direccionEnvio) });
      setDireccionGuardada(true);
      let usuarioLocal = {};
      try { usuarioLocal = JSON.parse(localStorage.getItem('usuario') || '{}'); } catch { /* el perfil sigue guardado en el servidor */ }
      localStorage.setItem('usuario', JSON.stringify({ ...usuarioLocal, direccionEnvio: datos.usuario?.direccionEnvio || direccionEnvio }));
      toast.success('Dirección de envío guardada en tu perfil.');
    } catch (error) {
      toast.error(error.message || 'No se pudo guardar la dirección.');
    } finally {
      setGuardandoDireccion(false);
    }
  };

  const obtenerCarrito = async () => {
    const token = localStorage.getItem('token');
    try {
      const res = await fetch(`${API_URL}/carrito`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      setProductos(data);

      const seleccionInicial = {};
      data.forEach(item => {
        if (item.detallesCustom && item.detallesCustom.length > 0) {
          seleccionInicial[item._id] = { jugadorIndex: 0 };
        }
      });
      setSeleccionJugadores(seleccionInicial);
    } catch (err) {
      console.error("Error al obtener carrito", err);
    }
  };

  const seleccionarJugador = (itemId, index) => {
    setSeleccionJugadores(prev => ({
      ...prev,
      [itemId]: { ...(prev[itemId] || {}), jugadorIndex: index }
    }));
  };

  const eliminarProducto = async (id) => {
    const token = localStorage.getItem('token');
    try {
      const res = await fetch(`${API_URL}/carrito/eliminar/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('No se pudo quitar el producto del carrito.');
      obtenerCarrito();
    } catch (err) {
      toast.error(err.message || 'No se pudo quitar el producto del carrito.');
    }
  };

  const cambiarCantidad = async (item, cantidad) => {
    const token = localStorage.getItem('token');
    try {
      const res = await fetch(`${API_URL}/carrito/item/${item._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ cantidad }),
      });
      const data = await res.json();
      if (!res.ok) return toast.error(data.mensaje || 'No se pudo cambiar la cantidad.');
      await obtenerCarrito();
    } catch (error) {
      toast.error('No se pudo conectar con la tienda.');
    }
  };

  const aplicarCupon = async (e) => {
    e.preventDefault();
    const codigo = codigoCupon.trim().toUpperCase();
    if (!codigo) return toast.error('Ingresá el código del cupón.');
    try {
      const res = await fetch(`${API_URL}/cupones/validar/${encodeURIComponent(codigo)}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setCuponAplicado(null);
        return toast.error(data.mensaje || 'El cupón no es válido.');
      }
      setCodigoCupon(data.codigo);
      setCuponAplicado({ codigo: data.codigo, descuento: Number(data.descuento) });
      toast.success(`Cupón aplicado: ${data.descuento}% de descuento`);
    } catch (error) {
      toast.error('No se pudo validar el cupón.');
    }
  };

  const esperarConfirmacionPago = async (externalReference, paymentWindow, token) => {
    if (confirmacionesEnCurso.has(externalReference)) {
      confirmacionActiva.current = false;
      return;
    }
    confirmacionesEnCurso.add(externalReference);
    const limite = Date.now() + 20 * 60 * 1000;

    while (Date.now() < limite) {
      await new Promise((resolve) => setTimeout(resolve, 15000));

      try {
        const res = await fetch(`${API_URL}/api/pagos/estado-checkout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({ externalReference })
        });
        const data = await res.json();

        if (res.ok && data.aprobado) {
          if (paymentWindow && !paymentWindow.closed) paymentWindow.close();
          sessionStorage.removeItem('checkoutExternalReference');
          localStorage.removeItem('carrito');
          setProductos([]);
          setEsperandoConfirmacion(false);
          confirmacionActiva.current = false;
          confirmacionesEnCurso.delete(externalReference);
          if (data.incidenciaStock) {
            programarToastCompra('warning', 'Tu pago fue aprobado, pero tenemos que confirmar la disponibilidad. Te contactaremos para resolverlo.');
          } else if (data.recompensa) {
            programarToastCompra('success', `¡Compra exitosa! Ganaste el cupón ${data.recompensa.codigo} con ${data.recompensa.descuento}% de descuento.`);
          } else {
            programarToastCompra('success', '¡Tu compra fue realizada con éxito! Ya figura en tu historial.');
          }
          navigate('/', { replace: true });
          return;
        }
        if (res.ok && ['rejected', 'cancelled', 'refunded'].includes(data.estado)) {
          sessionStorage.removeItem('checkoutExternalReference');
          if (paymentWindow && !paymentWindow.closed) paymentWindow.close();
          setEsperandoConfirmacion(false);
          confirmacionActiva.current = false;
          confirmacionesEnCurso.delete(externalReference);
          toast.error(data.estado === 'rejected' ? 'Mercado Pago rechazó el pago. Podés intentar otra vez.' : 'El pago fue cancelado.');
          return;
        }
      } catch (error) {
        console.error('No se pudo consultar el estado del pago:', error);
      }

    }

    setEsperandoConfirmacion(false);
    confirmacionActiva.current = false;
    confirmacionesEnCurso.delete(externalReference);
    toast.info('Seguimos esperando la confirmación. Podés volver al carrito para consultar el estado del pago.');
  };

  // Se abre el checkout en otra pestaña para que localhost pueda seguir
  // consultando a Mercado Pago y completar la compra sin una URL pública.
  const handleProcederAlPago = async () => {
    const token = localStorage.getItem('token');
    if (!token) {
      toast.error('Iniciá sesión para realizar la compra.');
      return;
    }

    if (productos.length === 0) {
      toast.error('El carrito está vacío.');
      return;
    }

    if (!direccionGuardada) {
      toast.error('Completá y guardá tu dirección de envío para continuar.');
      return;
    }
    if (!cotizacionEnvio || cotizacionEnvio.addressPostalCode !== codigoPostalNormalizado || cotizacionEnvio.addressKey !== claveDestinoEnvio) {
      toast.error('Calculá el envío nuevamente para la dirección actual antes de pagar.');
      return;
    }

    const ventanaPago = window.open('about:blank', '_blank');
    if (!ventanaPago) {
      toast.error('El navegador bloqueó la ventana de Mercado Pago. Permití las ventanas emergentes e intentá nuevamente.');
      return;
    }

    setCargandoPago(true);

    try {
      const res = await fetch(`${API_URL}/api/pagos/crear-preferencia`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ codigoCupon: cuponAplicado?.codigo || null, direccionEnvio, envio: cotizacionEnvio }),
      });

      const data = await res.json();

      if (res.ok && data.init_point && data.externalReference) {
        sessionStorage.setItem('checkoutExternalReference', data.externalReference);
        ventanaPago.location.href = data.init_point;
        confirmacionActiva.current = true;
        setEsperandoConfirmacion(true);
        void esperarConfirmacionPago(data.externalReference, ventanaPago, token);
      } else {
        ventanaPago.close();
        if (res.status === 409) setCotizacionEnvio(null);
        toast.error(data.error || 'Ocurrió un error al generar el pago.');
      }
    } catch (error) {
      ventanaPago.close();
      console.error("Error al conectar con Mercado Pago:", error);
      toast.error('No se pudo conectar con el servidor para iniciar el pago.');
    } finally {
      setCargandoPago(false);
    }
  };

  const redondear = (valor) => Math.round((Number(valor) + Number.EPSILON) * 100) / 100;
  const descuento = cuponAplicado?.descuento || 0;
  const subtotalCarrito = productos.reduce((acc, p) => {
    const precio = p.esPersonalizada ? (Number(p.precioCalculado) || 0) : (Number(p.camiseta?.precio) || 0) * (Number(p.cantidad) || 1);
    return acc + precio;
  }, 0);
  const total = productos.reduce((acc, p) => {
    const cantidad = Number(p.cantidad) || 1;
    const precioUnitario = p.esPersonalizada
      ? Number(p.precioUnitarioCalculado) || (Number(p.precioCalculado) || 0) / cantidad
      : Number(p.camiseta?.precio) || 0;
    const precioConDescuento = redondear(precioUnitario * (100 - descuento) / 100);
    return acc + precioConDescuento * cantidad;
  }, 0);
  const cotizacionVigente = cotizacionEnvio?.addressPostalCode === codigoPostalNormalizado
    && cotizacionEnvio?.addressKey === claveDestinoEnvio;
  const costoEnvio = cotizacionVigente ? Number(cotizacionEnvio.price) || 0 : 0;
  const totalConEnvio = total + costoEnvio;

  return (
    <section className="cart-page">
      <div className="page-title-block">
        <span className="section-eyebrow">TU SELECCIÓN</span>
        <h1>Tu carrito</h1>
        <p>Revisá tu pedido antes de continuar al pago.</p>
      </div>
      
      {productos.map((item) => {
        const configItem = seleccionJugadores[item._id] || { jugadorIndex: 0 };
        const jugadorActual = item.detallesCustom && item.detallesCustom[configItem.jugadorIndex];
        const filasStock = item.camiseta?.stockPorTalle || [];
        const stockDisponible = filasStock.length
          ? Number(filasStock.find((fila) => fila.talle === (item.talle || '')
            && String(fila.color || '').toLocaleLowerCase('es') === String(item.color || '').toLocaleLowerCase('es'))?.stock || 0)
          : Number(item.camiseta?.stock || 0);
        const subtotal = item.esPersonalizada
          ? (Number(item.precioCalculado) || 0)
          : (Number(item.camiseta?.precio) || 0) * (Number(item.cantidad) || 1);

        const imagenAMostrar = jugadorActual?.imagenUniforme3D
          || item.personalizacion?.imagenUniforme3D
          || item.personalizacion?.imagenBase64
          || jugadorActual?.imagenFrente
          || item.personalizacion?.imagenFrente
          || item.camiseta?.imagen;

        return (
          <article key={item._id} className="cart-item">
            <div className="cart-item-main">
              
              {/* Vista guardada del uniforme */}
              <div className="cart-image-wrap">
                <ImagenAmpliable
                  src={imagenAMostrar || '/logo.png'} 
                  alt={jugadorActual ? `Uniforme personalizado de ${jugadorActual.nombre || 'integrante'}${jugadorActual.numero ? `, número ${jugadorActual.numero}` : ''}` : 'Producto'} 
                  className="cart-image-trigger"
                  imgClassName="cart-item-image"
                  configuracion3D={obtenerConfiguracion3DPedido(item, jugadorActual)}
                />
              </div>

              {/* Información del Producto */}
              <div className="cart-item-info">
                <h3>
                  {item.esPersonalizada 
                    ? (item.nombrePedido || `Camiseta Personalizada (${item.personalizacion?.modeloBase?.toUpperCase() || 'EQUIPO'})`)
                    : item.camiseta?.nombre}
                </h3>
                {item.esPersonalizada && <p><b>Producto:</b> Camiseta personalizada · {item.personalizacion?.modeloBase?.toUpperCase() || 'EQUIPO'}</p>}
                {item.esPersonalizada && <p><b>Detalles de camiseta:</b> {item.personalizacion?.escudoUrl ? `escudo en el lado ${item.personalizacion.escudoLadoCamiseta || 'izquierdo'} del jugador` : 'sin escudo'} · {item.personalizacion?.frente?.tieneNumero ? `número ${item.personalizacion.frente.numero || ''} en ${item.personalizacion.frente.ubicacion || 'el centro'} del pecho` : 'sin número en el pecho'}</p>}
                {!!item.personalizacion?.equipacion?.prendasPersonalizadas?.length && <div className="cart-custom-garments"><b>Conjunto personalizado</b>{item.personalizacion.equipacion.prendasPersonalizadas.map((prenda) => <span key={prenda.tipo}>{prenda.tipo === 'pantalones' ? 'Pantalón' : 'Medias'} · {prenda.patron} · {prenda.talles?.join(', ')} · ${Number(prenda.precioUnitario || 0).toLocaleString('es-AR')} c/u</span>)}</div>}
                {item.personalizacion?.pantalon && <p className="cart-custom-pants-details"><b>Personalización del pantalón:</b> {item.personalizacion.pantalon.numeroFrente === true ? `número delantero (${item.personalizacion.pantalon.numeroLado || 'lateral'}, ${item.personalizacion.pantalon.numeroTamano || 100}%) por jugador (${(item.detallesCustom || []).map((jugador) => `#${jugador.numero || '—'}`).join(', ')})` : item.personalizacion.pantalon.numeroFrente === false ? 'sin número' : item.personalizacion.pantalon.numeroEspalda ? 'número en pedido anterior' : 'sin número'} · {item.personalizacion.pantalon.incluirEscudo ? `escudo delantero (${item.personalizacion.pantalon.escudoLado || 'lateral'}, ${item.personalizacion.pantalon.escudoTamano || 100}%)` : 'sin escudo delantero'} · {[item.personalizacion.pantalon.patrocinadorIzquierdo, item.personalizacion.pantalon.patrocinadorDerecho].filter(Boolean).length} patrocinador(es) traseros</p>}
                {item.nombrePedido && !item.esPersonalizada && <p><b>Pedido del equipo:</b> {item.nombrePedido}</p>}
                {item.talle && <p><b>Talle / variante:</b> {item.talle}</p>}
                {item.color && <p><b>Color:</b> {item.color}</p>}
                {item.sku && <p><b>SKU:</b> {item.sku}</p>}
                <p><b>Cantidad:</b> {item.cantidad}</p>
                
                {jugadorActual && (
                  <div className="cart-player-badge">
                    <span>
                      Viendo a: #{jugadorActual.numero} - {jugadorActual.nombre} (Talle: {jugadorActual.talle})
                    </span>
                  </div>
                )}

                <p className="cart-subtotal">
                  Subtotal: ${subtotal.toLocaleString('es-AR')}
                </p>
                {!item.esPersonalizada && (
                  <div aria-label="Cambiar cantidad" className="cart-quantity">
                    <button type="button" aria-label="Restar una unidad" onClick={() => cambiarCantidad(item, Math.max(1, item.cantidad - 1))} disabled={item.cantidad <= 1 || cargandoPago || esperandoConfirmacion}>−</button>
                    <span>{item.cantidad}</span>
                    <button type="button" aria-label="Sumar una unidad" onClick={() => cambiarCantidad(item, item.cantidad + 1)} disabled={cargandoPago || esperandoConfirmacion || item.cantidad >= stockDisponible}>+</button>
                  </div>
                )}
              </div>

              {/* Botón Eliminar */}
              <button type="button"
                onClick={() => eliminarProducto(item._id)} 
                disabled={cargandoPago || esperandoConfirmacion}
                className="cart-remove"
                aria-label="Quitar producto del carrito"
              >
                ×
              </button>
            </div>

            {/* Selector interactivo de Integrantes del Plantel */}
            {item.detallesCustom && item.detallesCustom.length > 0 && (
              <div className="cart-players">
                <h4>
                  Seleccioná un integrante para ver su uniforme
                </h4>
                <div className="cart-player-grid">
                  {item.detallesCustom.map((j, idx) => {
                    const estaSeleccionado = configItem.jugadorIndex === idx;
                    return (
                      <button type="button"
                        key={idx} 
                        onClick={() => seleccionarJugador(item._id, idx)}
                        className={`cart-player-option ${estaSeleccionado ? 'is-selected' : ''}`}
                        aria-pressed={estaSeleccionado}
                      >
                        <div className="cart-player-name">
                          #{j.numero || 'S/N'} - {j.nombre || 'SIN NOMBRE'}
                        </div>
                        <div className="cart-player-detail">
                          Talle: <b>{j.talle}</b> {j.esArquero && <span>(ARQ)</span>}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </article>
        );
      })}

      {productos.length > 0 && (
        <form onSubmit={aplicarCupon} className="cart-coupon-form">
          <label htmlFor="codigo-cupon">Cupón de descuento</label>
          <input id="codigo-cupon" value={codigoCupon} onChange={(e) => { setCodigoCupon(e.target.value); setCuponAplicado(null); }} placeholder="Código del cupón" />
          <button type="submit" disabled={!codigoCupon.trim() || cargandoPago || esperandoConfirmacion}>Aplicar</button>
          {cuponAplicado && <span role="status">{cuponAplicado.codigo}: {cuponAplicado.descuento}% aplicado</span>}
        </form>
      )}

      {productos.length > 0 && (
        <section className="cart-shipping-card" aria-labelledby="cart-shipping-title">
          <div className="cart-shipping-heading">
          <span className="section-eyebrow">ENTREGA A DOMICILIO</span>
            <h2 id="cart-shipping-title">Dirección y cotización de envío</h2>
            <p>Ingresá y guardá tu domicilio para calcular el costo de envío según el código postal.</p>
          </div>
          <DireccionEnvioCampos
            direccion={direccionEnvio}
            onChange={actualizarDireccionDesdeFormulario}
            disabled={guardandoDireccion || cargandoPago || esperandoConfirmacion}
            requiredAddress
            idPrefix="carrito-direccion"
          />
          <div className="cart-shipping-controls">
            <button type="button" onClick={guardarDireccionEnvio} disabled={guardandoDireccion || cargandoPago || esperandoConfirmacion}>
              {guardandoDireccion ? 'Guardando…' : direccionGuardada ? 'Actualizar dirección guardada' : 'Guardar dirección en mi perfil'}
            </button>
          </div>
          {!direccionGuardada && <p className="cart-shipping-note">Guardá la dirección antes de iniciar el pago.</p>}
          <CotizadorEnvios postalCode={direccionEnvio.codigoPostal} destination={direccionEnvio} disabled={guardandoDireccion || cargandoPago || esperandoConfirmacion} onSelect={setCotizacionEnvio} />
        </section>
      )}

      {productos.length === 0 && (
        <div role="status" className="cart-empty-state">
          <h3>Tu carrito está vacío</h3>
          <p>Explorá el catálogo y encontrá tu próximo artículo deportivo.</p>
          <button type="button" onClick={() => navigate('/')}>Volver al catálogo</button>
        </div>
      )}

      {productos.length > 0 && <div className="cart-summary">
        <div>
          <p>Subtotal de productos: ${subtotalCarrito.toLocaleString('es-AR')}</p>
          {descuento > 0 && <p>Descuento ({descuento}%): −${(subtotalCarrito - total).toLocaleString('es-AR')}</p>}
          <p className="cart-shipping-total">Envío: {cotizacionVigente ? `$${costoEnvio.toLocaleString('es-AR', { minimumFractionDigits: 2 })} · ${cotizacionEnvio.destinationSummary}` : 'Calculá el envío'}</p>
          <p className="cart-total-label">Total del pedido</p>
          <h3>Total: ${totalConEnvio.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</h3>
        </div>
        <p className="cart-shipping-disclosure">
          El importe se calcula con la tarifa configurada para el código postal del destino y se valida nuevamente antes del pago.
        </p>
        
        {/* 3. Botón de pago conectado */}
        {esperandoConfirmacion && (
          <p className="cart-payment-note">
            Completá el pago en la ventana de Mercado Pago. Al aprobarse, volverás al inicio y el carrito se vaciará.
          </p>
        )}
        <button 
          onClick={handleProcederAlPago}
          disabled={cargandoPago || esperandoConfirmacion || productos.length === 0 || !direccionGuardada || !cotizacionEnvio || !cotizacionVigente}
          className="btn-checkout"
        >
          {cargandoPago ? 'Iniciando pasarela...' : esperandoConfirmacion ? 'Esperando confirmación...' : 'Pagar con Mercado Pago 💳'}
        </button>
      </div>}
    </section>
  );
}
