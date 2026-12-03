import API_URL from './config';
import React, { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import "./ResetPassword.css"; 

export default function ResetPassword() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmar, setConfirmar] = useState("");

  const enviar = async (e) => {
    e.preventDefault();

    if (password !== confirmar) {
      toast.error("Las contraseñas no coinciden.");
      return;
    }

    try {
      await axios.post(`${API_URL}/auth/reset-password/${token}`, { password });
      toast.success("Contraseña actualizada correctamente.");
      setPassword("");
      setConfirmar("");

      // Redirigir al login luego de unos segundos
      setTimeout(() => {
        navigate("/login");
      }, 2500);
    } catch (error) {
      toast.error(error.response?.data?.mensaje || "No se pudo actualizar la contraseña.");
      console.error(error);
    }
  };

  return (
    <div className="reset-container">
      <div className="reset-card">
        <h2>🔒 Restablecer Contraseña</h2>
        <p className="reset-text">
          Ingresá tu nueva contraseña y confirmala para continuar.
        </p>
        <form onSubmit={enviar}>
          <input
            type="password"
            placeholder="Nueva contraseña"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            required
          />
          <input
            type="password"
            placeholder="Confirmar contraseña"
            value={confirmar}
            onChange={(e) => setConfirmar(e.target.value)}
            minLength={8}
            required
          />
          <button type="submit">Actualizar contraseña</button>
        </form>
      </div>
    </div>
  );
}
