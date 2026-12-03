import React, { useState } from 'react';
import { FaEnvelope, FaPaperPlane, FaRegClock, FaShieldAlt } from 'react-icons/fa';
import { toast } from 'react-toastify';
import API_URL from './config';

function Contacto() {
  const [enviado, setEnviado] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const manejarEnvio = async (event) => {
    event.preventDefault();
    const formulario = event.currentTarget;
    const datos = Object.fromEntries(new FormData(formulario));
    setEnviando(true);

    try {
      const respuesta = await fetch(`${API_URL}/contacto`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos),
      });
      const resultado = await respuesta.json();
      if (!respuesta.ok) throw new Error(resultado.mensaje || 'No se pudo enviar tu consulta.');

      formulario.reset();
      setEnviado(true);
      toast.success('Tu consulta llegó al equipo de ALBIGOL.');
    } catch (error) {
      toast.error(error.message || 'No se pudo enviar tu consulta. Intentá nuevamente.', { autoClose: 9000 });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="contacto-page">
      <header className="contacto-page-heading">
        <span className="section-eyebrow">ESTAMOS PARA AYUDARTE</span>
        <h2>Estamos para ayudarte.</h2>
        <p>¿Tenés una duda sobre un producto, un pedido o tu cuenta? Escribinos y te responderemos por correo.</p>
      </header>

      <div className="contacto-layout">
        <section className="contacto-container">
          {enviado ? (
            <div className="contacto-confirmacion" role="status" aria-live="polite">
              <span className="contacto-confirmacion-icon" aria-hidden="true">✓</span>
              <h3>¡Mensaje enviado!</h3>
              <p>Recibimos tu consulta. Te responderemos al correo que nos dejaste.</p>
              <button type="button" className="contacto-nuevo-mensaje" onClick={() => setEnviado(false)}>Enviar otra consulta</button>
            </div>
          ) : (
            <>
              <div className="contacto-form-title">
                <span className="contacto-icono-circulo"><FaEnvelope aria-hidden="true" /></span>
                <div>
                  <h3>Escribinos</h3>
                  <p>Completá tus datos y contanos en qué podemos ayudarte.</p>
                </div>
              </div>
              <form className="contacto-form" onSubmit={manejarEnvio}>
                <label>
                  <span>Nombre</span>
                  <input type="text" name="nombre" autoComplete="name" minLength="2" maxLength="100" placeholder="Tu nombre" required />
                </label>
                <label>
                  <span>Correo electrónico</span>
                  <input type="email" name="email" autoComplete="email" maxLength="254" placeholder="nombre@correo.com" required />
                </label>
                <label>
                  <span>Tu consulta</span>
                  <textarea name="mensaje" rows="5" minLength="10" maxLength="3000" placeholder="Escribí tu duda, sugerencia o consulta…" required />
                  <small>Incluí los detalles que nos ayuden a responderte mejor.</small>
                </label>
                <p className="contacto-alternative-help">
                  ¿Necesitás una respuesta directa? <a href="https://wa.me/5492645184793?text=Hola%2C%20quiero%20hacer%20una%20consulta%20a%20ALBIGOL." target="_blank" rel="noreferrer">Escribinos por WhatsApp.</a>
                </p>
                <button className="contacto-enviar" type="submit" disabled={enviando}>
                  <FaPaperPlane aria-hidden="true" />
                  {enviando ? 'Enviando consulta…' : 'Enviar consulta'}
                </button>
              </form>
            </>
          )}
        </section>

        <aside className="contacto-info">
          <span className="section-eyebrow">ALBIGOL · ATENCIÓN</span>
          <h3>Una mano con tu compra.</h3>
          <p>El equipo de la tienda está para acompañarte antes y después de elegir tus productos.</p>
          <div className="contacto-info-item">
            <span className="contacto-info-icon"><FaRegClock aria-hidden="true" /></span>
            <div><strong>Respuesta por correo</strong><small>Te contestamos en el correo que indiques.</small></div>
          </div>
          <div className="contacto-info-item">
            <span className="contacto-info-icon"><FaShieldAlt aria-hidden="true" /></span>
            <div><strong>Tu consulta es privada</strong><small>Usamos tus datos solo para responderte.</small></div>
          </div>
          <div className="contacto-info-nota">Si nos escribís por un pedido, incluí el número de orden para que podamos ubicarlo más rápido.</div>
        </aside>
      </div>
    </div>
  );
}

export default Contacto;
