import API_URL from './config';
import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { auth, googleProvider } from "./firebase";
import { signInWithPopup } from "firebase/auth";
import axios from "axios";
import "./Auth.css";

export default function Login({ setUsuario, setToken }) {
  const [login, setLogin] = useState({ email: "", password: "" });
  const navigate = useNavigate();

  const handleAuthChange = (e) => {
    const { name, value } = e.target;
    setLogin((prev) => ({ ...prev, [name]: value }));
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_URL}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(login),
      });
      const data = await res.json();

      if (data.token) {
        const usuario = {
          nombre: data.nombre,
          email: login.email.trim().toLowerCase(),
          rol: data.rol,
          foto: data.foto || '',
        };
        setUsuario(usuario);
        setToken(data.token);
        localStorage.setItem("token", data.token);
        localStorage.setItem("usuario", JSON.stringify(usuario));
        toast.success("Inicio de sesión exitoso.");
        navigate("/"); // Redirige a la página principal
      } else {
        toast.error(data.mensaje || "Credenciales incorrectas");
      }
    } catch (err) {
      toast.error("No se pudo iniciar sesión.");
    }
  };

  const iniciarConGoogle = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const idToken = await result.user.getIdToken();

      const res = await axios.post(`${API_URL}/auth/google-login`, {
        token: idToken,
      });
      const data = res.data;

      localStorage.setItem("token", data.token);
      localStorage.setItem("usuario", JSON.stringify(data.usuario));

      setUsuario(data.usuario);
      setToken(data.token);
      toast.success(`Bienvenido, ${data.usuario.nombre}.`);
      navigate("/");
    } catch (error) {
      console.error("Error al iniciar sesión con Google:", error);
      toast.error("No se pudo iniciar sesión con Google.");
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>🔑 Iniciar Sesión</h2>
        <form onSubmit={handleLogin} className="auth-form-inner">
          <div className="auth-group">
            <label>Correo Electrónico</label>
            <input
              type="email"
              name="email"
              placeholder="tu@email.com"
              value={login.email}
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
              value={login.password}
              onChange={handleAuthChange}
              minLength={8}
              required
            />
          </div>

          <button type="submit" className="auth-button">
            Iniciar sesión
          </button>
        </form>

        <button className="google-btn" onClick={iniciarConGoogle}>
          <img
            src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg"
            alt="Google"
            style={{ width: "20px", marginRight: "8px" }}
          />
          Iniciar sesión con Google
        </button>

        <div className="auth-links">
          <p>
            <Link to="/forgot-password">¿Olvidaste tu contraseña?</Link>
          </p>
          <hr className="auth-divider" />
          <p>
            ¿No tenés cuenta?{" "}
            <Link to="/registro" className="auth-highlight">
              Registrate acá
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
