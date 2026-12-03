import React from "react";
import "./WhatsAppButton.css";

export default function WhatsAppButton() {
  const telefono = "5492645184793"; 
  const mensaje = "Hola! Quisiera hacer una consulta sobre un producto deportivo 🩵⚽";

  const url = `https://wa.me/${telefono}?text=${encodeURIComponent(mensaje)}`;

  return (
    <a
      href={url}
      className="whatsapp-float"
      target="_blank"
      rel="noopener noreferrer"
    >
      <img
        src="https://cdn-icons-png.flaticon.com/512/124/124034.png"
        alt="WhatsApp"
        className="whatsapp-icon"
      />
    </a>
  );
}
