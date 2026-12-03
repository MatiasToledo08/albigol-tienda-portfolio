// albigol-mobile/context/CarritoContext.js
import React, { createContext, useCallback, useState } from 'react';

export const CarritoContext = createContext();

export const CarritoProvider = ({ children }) => {
  const [carrito, setCarrito] = useState([]);

  // camiseta debe ser { _id, nombre, precio, imagen, talle } (o similar)
  const agregarAlCarrito = useCallback((camiseta) => {
    setCarrito((prev) => {
      const index = prev.findIndex(
        (item) => item._id === camiseta._id && item.talle === camiseta.talle
      );

      if (index !== -1) {
        const nuevo = [...prev];
        nuevo[index].cantidad = (nuevo[index].cantidad || 1) + 1;
        return nuevo;
      }

      return [...prev, { ...camiseta, cantidad: 1 }];
    });
  }, []);

  const eliminarDelCarrito = useCallback((id, talle) => {
    setCarrito((prev) =>
      prev.filter((item) => !(item._id === id && item.talle === talle))
    );
  }, []);

  const cambiarCantidad = useCallback((id, talle, nuevaCantidad) => {
    setCarrito((prev) => {
      return prev.map((item) => {
        if (item._id === id && item.talle === talle) {
          return { ...item, cantidad: Math.max(1, nuevaCantidad) };
        }
        return item;
      });
    });
  }, []);

  const vaciarCarrito = useCallback(() => setCarrito([]), []);
  const reemplazarCarrito = useCallback((productos) => setCarrito(Array.isArray(productos) ? productos : []), []);

  return (
    <CarritoContext.Provider
      value={{
        carrito,
        agregarAlCarrito,
        eliminarDelCarrito,
        cambiarCantidad,
        vaciarCarrito,
        reemplazarCarrito,
      }}
    >
      {children}
    </CarritoContext.Provider>
  );
};
