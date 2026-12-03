import API_URL from './config';
import React, { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import { confirmarConToast } from './notificaciones';

export default function AdminCupones() {
  const [cupones, setCupones] = useState([]);
  const [codigo, setCodigo] = useState("");
  const [descuento, setDescuento] = useState("");
  const [fechaExpiracion, setFechaExpiracion] = useState("");
  const [cargando, setCargando] = useState(false);
  const [configRecompensas, setConfigRecompensas] = useState({ activo: true, comprasNecesarias: 3, descuento: 10, vigenciaDias: 30 });
  const [guardandoRecompensas, setGuardandoRecompensas] = useState(false);
  const configAuth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` } });

  // Cargar cupones existentes
  const cargarCupones = async () => {
    try {
      const res = await axios.get(`${API_URL}/cupones`, configAuth());
      setCupones(res.data);
    } catch (error) {
      toast.error(error.response?.data?.mensaje || "No se pudieron cargar los cupones");
    }
  };

  const cargarProgramaRecompensas = async () => {
    try {
      const res = await axios.get(`${API_URL}/cupones/recompensas/configuracion`, configAuth());
      setConfigRecompensas({
        activo: Boolean(res.data.activo),
        comprasNecesarias: Number(res.data.comprasNecesarias) || 3,
        descuento: Number(res.data.descuento) || 10,
        vigenciaDias: Number(res.data.vigenciaDias) || 30,
      });
    } catch (error) {
      toast.error(error.response?.data?.mensaje || 'No se pudo cargar el programa de recompensas.');
    }
  };

  useEffect(() => {
    cargarCupones();
    cargarProgramaRecompensas();
  }, []);

  const guardarProgramaRecompensas = async (event) => {
    event.preventDefault();
    setGuardandoRecompensas(true);
    try {
      const res = await axios.put(`${API_URL}/cupones/recompensas/configuracion`, configRecompensas, configAuth());
      setConfigRecompensas({
        activo: Boolean(res.data.activo),
        comprasNecesarias: Number(res.data.comprasNecesarias),
        descuento: Number(res.data.descuento),
        vigenciaDias: Number(res.data.vigenciaDias),
      });
      toast.success('Programa de recompensas guardado.');
    } catch (error) {
      toast.error(error.response?.data?.mensaje || 'No se pudo guardar el programa de recompensas.');
    } finally {
      setGuardandoRecompensas(false);
    }
  };

  // Crear un nuevo cupón
  const crearCupon = async (e) => {
    e.preventDefault();
    setCargando(true);
    try {
      const res = await axios.post(`${API_URL}/cupones`, {
        codigo: codigo.trim().toUpperCase(),
        descuento: Number(descuento),
        fechaExpiracion: fechaExpiracion || null,
      }, configAuth());
      toast.success("Cupón creado correctamente.");
      setCodigo("");
      setDescuento("");
      setFechaExpiracion("");
      cargarCupones();
    } catch (error) {
      toast.error(error.response?.data?.mensaje || "No se pudo crear el cupón");
    } finally {
      setCargando(false);
    }
  };

  // Eliminar cupón
  const eliminarCupon = async (id) => {
    if (!await confirmarConToast("¿Querés eliminar este cupón?")) return;
    try {
      await axios.delete(`${API_URL}/cupones/${id}`, configAuth());
      toast.success("Cupón eliminado.");
      cargarCupones();
    } catch (error) {
      toast.error(error.response?.data?.mensaje || "No se pudo eliminar el cupón");
    }
  };

  return (
    <div className="admin-cupones">
      <h2>🎟️ Gestión de Cupones</h2>

      <section className="loyalty-admin-card">
        <div className="loyalty-admin-heading">
          <div><h3>Programa de recompensas</h3><p>Premiá a quienes vuelven a comprar en ALBIGOL.</p></div>
          <label className="loyalty-admin-toggle"><input type="checkbox" checked={configRecompensas.activo} onChange={(e) => setConfigRecompensas((actual) => ({ ...actual, activo: e.target.checked }))} /> Activo</label>
        </div>
        <form onSubmit={guardarProgramaRecompensas}>
          <div className="loyalty-admin-fields">
            <label>Compras aprobadas necesarias<input type="number" min="2" max="20" step="1" value={configRecompensas.comprasNecesarias} onChange={(e) => setConfigRecompensas((actual) => ({ ...actual, comprasNecesarias: e.target.value }))} required /></label>
            <label>Descuento del premio (%)<input type="number" min="1" max="99" step="1" value={configRecompensas.descuento} onChange={(e) => setConfigRecompensas((actual) => ({ ...actual, descuento: e.target.value }))} required /></label>
            <label>Vigencia del cupón (días)<input type="number" min="1" max="365" step="1" value={configRecompensas.vigenciaDias} onChange={(e) => setConfigRecompensas((actual) => ({ ...actual, vigenciaDias: e.target.value }))} required /></label>
          </div>
          <p className="loyalty-admin-note">Solo cuentan pagos aprobados desde que se activa el programa. Cambiar la cantidad de compras reinicia el progreso de todos; los premios ya emitidos se conservan.</p>
          <button type="submit" disabled={guardandoRecompensas}>{guardandoRecompensas ? 'Guardando…' : 'Guardar programa'}</button>
        </form>
      </section>

      <form className="form-cupon" onSubmit={crearCupon}>
        <input
          type="text"
          placeholder="Código del cupón"
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          required
        />
        <input
          type="number"
          placeholder="% Descuento"
          value={descuento}
          min="1"
          max="99"
          step="1"
          onChange={(e) => setDescuento(e.target.value)}
          required
        />
        <input
          type="date"
          value={fechaExpiracion}
          onChange={(e) => setFechaExpiracion(e.target.value)}
        />
        <button type="submit" disabled={cargando}>{cargando ? 'Guardando…' : 'Agregar cupón'}</button>
      </form>

      <div className="lista-cupones">
        {cupones.length === 0 ? (
          <p>No hay cupones registrados</p>
        ) : (
          cupones.map((c) => (
            <div key={c._id} className="cupon-card">
              <p>
                <strong>{c.codigo}</strong> — {c.descuento}%{" "}
                {c.fechaExpiracion && (
                  <span>
                    (vence: {new Date(c.fechaExpiracion).toLocaleDateString()})
                  </span>
                )}
              </p>
              <button type="button" onClick={() => eliminarCupon(c._id)}>Eliminar</button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
