import API_URL from './config';
import React, { createContext, useContext, useState, useEffect } from "react";

const CartContext = createContext();

export const CartProvider = ({ children }) => {
  const [carrito, setCarrito] = useState([]);
  const [cargando, setCargando] = useState(false);

  const obtenerCarritoBackend = async () => {
    const token = localStorage.getItem("token");
    if (!token) return;

    setCargando(true);
    try {
      const res = await fetch(`${API_URL}/carrito`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setCarrito(Array.isArray(data) ? data : data.items || []);
      }
    } catch (error) {
      console.error("Error al sincronizar CartContext:", error);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    obtenerCarritoBackend();
  }, []);

  return (
    <CartContext.Provider value={{ carrito, setCarrito, obtenerCarritoBackend, cargando }}>
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => useContext(CartContext);