import API_URL from './config';
import React, { useState, useRef, useEffect } from 'react';

const WHATSAPP_ALBIGOL = 'https://wa.me/5492645184793?text=Hola%2C%20necesito%20ayuda%20con%20ALBIGOL.';
const PREGUNTAS_RAPIDAS = [
  '¿Qué productos venden?',
  '¿Cómo personalizo mi camiseta?',
  '¿Cómo solicito un cambio o devolución?',
  '¿Puedo volver a comprar un diseño?',
  '¿Cómo calculo el envío?',
];

function respuestaLocal(consulta) {
  const texto = String(consulta || '').toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/que venden|productos|categorias|articulos deportivos/.test(texto)) {
    return { texto: 'En el catálogo vas a encontrar camisetas de fútbol y personalizadas, botines, medias, pantalones, indumentaria, accesorios, equipamiento y otros artículos deportivos. La disponibilidad depende de lo publicado en cada momento.', mostrarWhatsApp: false };
  }
  if (/descuento|mayorista|por cantidad|pedido de equipo/.test(texto)) {
    return { texto: 'En el modo de pedido para equipo del personalizador se calcula automáticamente un descuento por cantidad: 10% desde 5 camisetas, 15% desde 10 y 20% desde 20. El total actualizado aparece antes de agregar el diseño al carrito.', mostrarWhatsApp: false };
  }
  if (/historial|mis compras|repet|volver a comprar|recompr|pedido anterior|guardar.*disen|disen.*guardar/.test(texto)) {
    return { texto: 'El personalizador guarda el borrador en este navegador para que puedas retomarlo. Si ya compraste un diseño, iniciá sesión y buscá la compra en “Mis compras”: desde ahí podés volver a agregar ese diseño al carrito.', mostrarWhatsApp: false };
  }
  if (/talle|medida|size/.test(texto)) {
    return { texto: 'Abrí el producto para ver los talles, colores y cantidades disponibles. En botines se muestran las numeraciones cargadas para ese modelo; si necesitás medidas que no figuran, consultanos por WhatsApp.', mostrarWhatsApp: true };
  }
  if (/envio|entrega|correo|paquete/.test(texto)) {
    return { texto: 'Desde el carrito podés guardar tu dirección y cotizar el envío con el código postal. La tarifa disponible se muestra antes de pagar; si no aparece una para tu zona, escribinos por WhatsApp. El cotizador no informa un plazo de entrega.', mostrarWhatsApp: true };
  }
  if (/cambio|devol|reintegro/.test(texto)) {
    return { texto: 'Si ya compraste, iniciá sesión y abrí “Mis compras”. En el producto correspondiente elegí “Solicitar cambio, devolución o ayuda”, contanos qué pasó y seguí el estado desde esa misma compra. Enviar la solicitud no significa que ya esté aprobada. Para un pedido que no aparece en tu historial, escribinos por WhatsApp.', mostrarWhatsApp: true };
  }
  if (/cuello/.test(texto)) {
    return { texto: 'Por ahora el personalizador no incluye una opción para cambiar el tipo de cuello. Sí podés elegir patrón y colores, subir escudo y patrocinadores, y configurar nombre y números.', mostrarWhatsApp: false };
  }
  if (/pago|pagar|mercado pago|tarjeta|cuotas/.test(texto)) {
    return { texto: 'El pago se completa mediante Mercado Pago. Antes, desde el carrito podés guardar tu dirección y calcular el envío con tu código postal; el costo disponible se suma al total. Si no aparece una tarifa para tu zona, escribinos por WhatsApp.', mostrarWhatsApp: false };
  }
  if (/personaliz|disen|diseñ|nombre|numero|número|cuello|fuente|tipografia|estampad/.test(texto)) {
    return { texto: 'En “Personalizar” podés armar una camiseta individual o un pedido para equipo, elegir patrón y colores, subir un escudo y patrocinadores, y configurar nombres y números con distintas tipografías. En los pedidos para equipo también podés cargar integrantes, sus talles y marcar quién ataja; podés sumar pantalón y medias personalizados. El visor 3D te permite girar el uniforme. El borrador queda guardado en este navegador para retomarlo después; los diseños comprados se pueden repetir desde “Mis compras”.', mostrarWhatsApp: false };
  }
  if (/titular|suplente|arquero|marca|equipo|retro|manga larga|edicion especial|temporada/.test(texto)) {
    return { texto: 'En las camisetas vas a encontrar opciones de equipo y marca, modelos como titular, suplente o arquero, y colecciones como retro, manga larga y edición especial. También hay filtros por temporada. Las opciones disponibles se muestran en el catálogo.', mostrarWhatsApp: false };
  }
  if (/carrito|comprar|compra|pedido|agregar/.test(texto)) {
    return { texto: 'Elegí un producto del catálogo, seleccioná las variantes disponibles (como talle y color) y agregalo al carrito. Desde ahí podés revisar el pedido e iniciar el pago; si tenés un problema con una compra ya hecha, escribinos por WhatsApp.', mostrarWhatsApp: false };
  }
  if (/stock|disponib|precio|valor/.test(texto)) {
    return { texto: 'El catálogo muestra el precio y las variantes disponibles de cada producto. Abrí un artículo para consultar sus fotos, talles, colores y stock vigente.', mostrarWhatsApp: false };
  }
  return { texto: 'Puedo orientarte sobre el catálogo, talles, personalización, compras, envíos y solicitudes de postventa. Para consultar stock o precio de un artículo concreto, revisá su ficha en la tienda. Si necesitás ayuda con una compra, escribinos por WhatsApp.', mostrarWhatsApp: true };
}

export default function ChatbotWidget() {
  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState([
    { remitente: 'bot', texto: '¡Hola! ⚽ Soy AlbiBot, la guía de ALBIGOL. Puedo orientarte sobre productos, personalización, compras y envíos. ¿Qué necesitás saber?' }
  ]);
  const [input, setInput] = useState('');
  const [cargando, setCargando] = useState(false);
  const chatMessagesRef = useRef(null);

  // Auto-scroll hacia el último mensaje
  useEffect(() => {
    if (abierto) {
      const contenedorMensajes = chatMessagesRef.current;
      contenedorMensajes?.scrollTo({ top: contenedorMensajes.scrollHeight, behavior: 'smooth' });
    }
  }, [mensajes, abierto]);

  const responderPreguntaRapida = (pregunta) => {
    const respuesta = respuestaLocal(pregunta);
    setMensajes((prev) => [
      ...prev,
      { remitente: 'usuario', texto: pregunta },
      { remitente: 'bot', ...respuesta },
    ]);
  };

  const enviarMensaje = async (e) => {
    e.preventDefault();
    if (!input.trim() || cargando) return;

    const textoUsuario = input.trim();
    
    setMensajes((prev) => [...prev, { remitente: 'usuario', texto: textoUsuario }]);
    setInput('');
    setCargando(true);

    const controlador = new AbortController();
    const timeout = window.setTimeout(() => controlador.abort(), 12000);
    try {
      const response = await fetch(`${API_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mensaje: textoUsuario }),
        signal: controlador.signal,
      });

      const data = await response.json().catch(() => ({}));
      const respuesta = data.respuesta || data.mensaje;
      if (!response.ok || !respuesta) throw new Error('El asistente automático no está disponible.');

      setMensajes((prev) => [
        ...prev,
        { remitente: 'bot', texto: respuesta || 'No pude obtener una respuesta.' }
      ]);
    } catch {
      const respuesta = respuestaLocal(textoUsuario);
      setMensajes((prev) => [
        ...prev,
        { remitente: 'bot', ...respuesta },
      ]);
    } finally {
      window.clearTimeout(timeout);
      setCargando(false);
    }
  };

  return (
    <div className="chat-widget-anchor">
      {/* Ventana flotante del Chat */}
      {abierto && (
        <div className="chat-panel" role="dialog" aria-label="Chat con AlbiBot">
          {/* Encabezado */}
          <div className="chat-header">
            <div className="chat-brand">
              <span aria-hidden="true">⚽</span>
              <div><strong>AlbiBot</strong><small>Guía rápida de ALBIGOL</small></div>
            </div>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              className="chat-close"
              title="Cerrar ventana"
              aria-label="Cerrar chat"
            >
              ✕
            </button>
          </div>

          {/* Listado de mensajes */}
          <div ref={chatMessagesRef} className="chat-messages" aria-live="polite">
            {mensajes.map((m, idx) => (
              <div
                key={idx}
                className={`chat-message ${m.remitente === 'usuario' ? 'chat-message-user' : 'chat-message-bot'}`}
              >
                {m.texto}
                {m.mostrarWhatsApp && <a className="chat-whatsapp-link" href={WHATSAPP_ALBIGOL} target="_blank" rel="noreferrer">Escribinos por WhatsApp</a>}
              </div>
            ))}
            {mensajes.length === 1 && !cargando && (
              <div className="chat-quick-questions" aria-label="Consultas frecuentes">
                {PREGUNTAS_RAPIDAS.map((pregunta) => (
                  <button type="button" key={pregunta} onClick={() => responderPreguntaRapida(pregunta)}>{pregunta}</button>
                ))}
              </div>
            )}
            {cargando && (
              <div className="chat-typing" role="status">
                Escribiendo...
              </div>
            )}
          </div>

          {/* Formulario de entrada */}
          <form onSubmit={enviarMensaje} className="chat-compose">
            <input
              type="text"
              placeholder="Preguntá sobre productos, talles o diseños..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="chat-input"
              aria-label="Escribí tu consulta"
            />
            <button
              type="submit"
              disabled={cargando}
              className="chat-send"
              aria-label="Enviar mensaje"
            >
              ➔
            </button>
          </form>
        </div>
      )}

      {/* Botón Flotante Principal (Siempre visible con animación) */}
      <button
        type="button"
        onClick={() => setAbierto(!abierto)}
        className={`btn-albibot ${abierto ? 'is-open' : ''}`}
        title={abierto ? "Cerrar chat" : "Abrir AlbiBot"}
        aria-label={abierto ? "Cerrar chat" : "Abrir AlbiBot"}
        aria-expanded={abierto}
      >
        {abierto ? '✕' : '💬'}
      </button>
    </div>
  );
}
