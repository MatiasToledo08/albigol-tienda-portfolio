import React from 'react';
import { toast } from 'react-toastify';

const CLAVE_TOAST_COMPRA = 'albigol:toast-compra';

export const programarToastCompra = (tipo, mensaje) => {
  sessionStorage.setItem(CLAVE_TOAST_COMPRA, JSON.stringify({ tipo, mensaje }));
};

export const consumirToastCompra = () => {
  const guardada = sessionStorage.getItem(CLAVE_TOAST_COMPRA);
  if (!guardada) return null;

  sessionStorage.removeItem(CLAVE_TOAST_COMPRA);
  try {
    const notificacion = JSON.parse(guardada);
    return typeof notificacion.mensaje === 'string' && notificacion.mensaje
      ? notificacion
      : null;
  } catch {
    return null;
  }
};

export const confirmarConToast = (mensaje, textoAccion = 'Eliminar') => new Promise((resolve) => {
  let resuelta = false;
  const finalizar = (valor, cerrar) => {
    if (resuelta) return;
    resuelta = true;
    resolve(valor);
    cerrar?.();
  };

  toast(({ closeToast }) => (
    <div className="toast-confirmacion">
      <p>{mensaje}</p>
      <div className="toast-confirmacion-acciones">
        <button type="button" className="toast-confirmacion-cancelar" onClick={() => finalizar(false, closeToast)}>
          Cancelar
        </button>
        <button type="button" className="toast-confirmacion-aceptar" onClick={() => finalizar(true, closeToast)}>
          {textoAccion}
        </button>
      </div>
    </div>
  ), {
    autoClose: false,
    closeOnClick: false,
    closeButton: false,
    draggable: false,
    className: 'albigol-toast-confirmation',
    onClose: () => finalizar(false),
  });
});
