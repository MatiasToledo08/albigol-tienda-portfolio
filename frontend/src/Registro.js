import API_URL from './config';
import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import "./Auth.css";

export default function Registro() {
  const [registro, setRegistro] = useState({
    nombre: "",
    email: "",
    password: "",
  });
  const navigate = useNavigate();

  const handleAuthChange = (e) => {
    const { name, value } = e.target;
    setRegistro((prev) => ({ ...prev, [name]: value }));
  };

  const handleRegistro = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_URL}/registro`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(registro),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(data.mensaje || "Registro exitoso.");
        navigate("/login");
      } else {
        toast.error(data.mensaje || "No se pudo registrar la cuenta.");
      }
    } catch (err) {
      toast.error("No se pudo registrar la cuenta.");
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>📝 Crear Cuenta</h2>
        <form onSubmit={handleRegistro} className="auth-form-inner">
          <div className="auth-group">
            <label>Nombre Completo</label>
            <input
              type="text"
              name="nombre"
              placeholder="Tu nombre"
              value={registro.nombre}
              onChange={handleAuthChange}
              required
            />
          </div>

          <div className="auth-group">
            <label>Correo Electrónico</label>
            <input
              type="email"
              name="email"
              placeholder="tu@email.com"
              value={registro.email}
              onChange={handleAuthChange}
              required
            />
          </div>

          <div className="auth-group">
            <label>Contraseña</label>
            <input
              type="password"
              name="password"
              placeholder="••••••••"
              value={registro.password}
              onChange={handleAuthChange}
              minLength={8}
              required
            />
          </div>

          <button type="submit" className="auth-button">
            Registrarse
          </button>
        </form>

        <div className="auth-links">
          <p>
            ¿Ya tenés una cuenta?{" "}
            <Link to="/login" className="auth-highlight">
              Iniciá sesión acá
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
