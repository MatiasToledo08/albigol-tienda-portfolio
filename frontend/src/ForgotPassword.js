import API_URL from './config';
import React, { useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";
import "./ForgotPassword.css"; 

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const navigate = useNavigate();

  const enviar = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API_URL}/auth/forgot-password`, { email });
      toast.success("Si el correo existe, te enviamos un enlace.");
      setEmail("");

      //Redirigir automáticamente al login después de unos segundos
      setTimeout(() => {
        navigate("/login");
      }, 2500);
    } catch (error) {
      toast.error(error.response?.data?.mensaje || "No se pudo solicitar el enlace.");
    }
  };

  return (
    <div className="forgot-container">
      <div className="forgot-card">
        <h2>🔑 Recuperar Contraseña</h2>
        <p className="forgot-text">
          Ingresá tu correo electrónico y te enviaremos un enlace para restablecer tu contraseña.
        </p>
        <form onSubmit={enviar}>
          <input
            type="email"
            placeholder="tu@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <button type="submit">Enviar enlace</button>
        </form>
      </div>
    </div>
  );
}
