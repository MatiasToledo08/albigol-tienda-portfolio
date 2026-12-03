# ALBIGOL — tienda de camisetas

Proyecto full stack de comercio electrónico para una tienda de indumentaria deportiva, preparado como muestra de portfolio.

## Funciones principales

- Catálogo de productos, variantes, talles y stock.
- Carrito y checkout con integración de Mercado Pago.
- Panel de administración para pedidos, productos, inventario y envíos.
- Notificaciones de pedidos y correos de actualización de estado.
- Registro, inicio de sesión y perfil de usuario.
- Aplicación móvil complementaria con React Native y Expo.

## Tecnologías

- Frontend web: React.
- Backend: Node.js, Express y MongoDB con Mongoose.
- Imágenes de productos y perfiles: MongoDB GridFS.
- App móvil: React Native y Expo.
- Servicios integrados: Mercado Pago, Firebase y Nodemailer.

## Ejecutar en local

1. Instalá Node.js y configurá MongoDB.
2. Copiá `.env.example` a `backend/.env` y completá las variables necesarias. Para más detalles, consultá [CONFIGURACION.md](CONFIGURACION.md).
3. En una terminal, desde `backend`, ejecutá `npm install` y luego `node index.js`.
4. En otra terminal, desde `frontend`, ejecutá `npm install` y `npm start`.

La app móvil está en `albigol-mobile`; sus pasos de configuración están en `CONFIGURACION.md`.

## Nota para la demo

Este repositorio no incluye claves ni credenciales. Para una demostración pública, usá datos de prueba y credenciales de sandbox. No cargues datos reales de clientes ni realices compras reales desde una demo de portfolio.
