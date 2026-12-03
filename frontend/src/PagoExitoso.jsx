import API_URL from './config';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { programarToastCompra } from './notificaciones';

export default function PagoExitoso() {
  const navigate = useNavigate();
  const [intento, setIntento] = useState(0);
  const [estado, setEstado] = useState('confirmando');
  const [mensaje, setMensaje] = useState('Estamos confirmando tu pago y registrando la compra...');

  useEffect(() => {
    let activo = true;
    let temporizador;

    const confirmarPago = async () => {
      const token = localStorage.getItem('token');
      const parametros = new URLSearchParams(window.location.search);
      const paymentId = parametros.get('payment_id') || parametros.get('collection_id');

      if (!token || !paymentId) {
        if (activo) {
          setEstado('error');
          setMensaje('No pudimos verificar el pago. Iniciá sesión e intentá confirmar nuevamente desde el regreso de Mercado Pago.');
        }
        return;
      }

      setEstado('confirmando');
      setMensaje('Estamos confirmando tu pago y registrando la compra...');

      try {
        const res = await fetch(`${API_URL}/api/pagos/confirmar`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ paymentId })
        });
        const data = await res.json();

        if (!res.ok || !data.aprobado) {
          throw new Error(data.error || 'Mercado Pago todavía no confirmó la compra.');
        }

        if (!activo) return;
        localStorage.removeItem('carrito');
        sessionStorage.removeItem('checkoutExternalReference');
        setEstado('completado');
        setMensaje(data.incidenciaStock
          ? 'El pago fue aprobado y la orden quedó registrada. Vamos a contactarte para confirmar un detalle de disponibilidad.'
          : '¡Compra registrada! El carrito está vacío. Volviendo al inicio...');
        if (data.incidenciaStock) {
          programarToastCompra('warning', 'Tu pago fue aprobado. Te contactaremos para confirmar la disponibilidad.');
        } else if (data.recompensa) {
          programarToastCompra('success', `¡Compra exitosa! Ganaste el cupón ${data.recompensa.codigo} con ${data.recompensa.descuento}% de descuento.`);
        } else {
          programarToastCompra('success', '¡Tu compra fue realizada con éxito! Ya figura en tu historial.');
        }
        temporizador = setTimeout(() => navigate('/', { replace: true }), 1200);
      } catch (error) {
        if (!activo) return;
        console.error('Error al confirmar la compra:', error);
        setEstado('error');
        setMensaje(error.message || 'No pudimos confirmar la compra.');
      }
    };

    confirmarPago();
    return () => {
      activo = false;
      clearTimeout(temporizador);
    };
  }, [intento, navigate]);

  return (
    <div className={`payment-result-page payment-result-${estado}`} role="status" aria-live="polite">
      <section className="payment-result-card">
        <span className="payment-result-icon" aria-hidden="true">
          {estado === 'completado' ? '✓' : estado === 'error' ? '!' : '…'}
        </span>
        <span className="section-eyebrow">ALBIGOL · TU COMPRA</span>
        <h1>{estado === 'completado' ? '¡Pago realizado con éxito!' : estado === 'error' ? 'No pudimos confirmar el pago' : 'Confirmando tu compra'}</h1>
        <p>{mensaje}</p>
        {estado === 'error' && (
          <button
            type="button"
            className="payment-result-retry"
            onClick={() => setIntento((actual) => actual + 1)}
          >
            Reintentar confirmación
          </button>
        )}
        <Link to="/" className="payment-result-link">Volver a la tienda</Link>
      </section>
    </div>
  );
}
