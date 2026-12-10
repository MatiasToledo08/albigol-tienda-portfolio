# ALBIGOL — tienda de camisetas deportivas

Proyecto full stack de comercio electrónico para una tienda de indumentaria deportiva, preparado como muestra de portfolio.

## Funciones principales

- Catálogo de productos, variantes, talles y stock.
- Carrito y checkout con integración de Mercado Pago.
- Panel de administración para pedidos, productos, inventario y envíos.
- Notificaciones de pedidos y correos de actualización de estado.
- Registro, inicio de sesión y perfil de usuario.
- Aplicación móvil complementaria con React Native y Expo.
- Notificaciones por correo transaccional mediante Brevo.

## Tecnologías

- Frontend web: React.
- Backend: Node.js, Express y MongoDB con Mongoose.
- Imágenes de productos y perfiles: MongoDB GridFS.
- App móvil: React Native y Expo.
- Servicios integrados: Mercado Pago, Firebase y Brevo. Nodemailer queda como alternativa para el desarrollo local.

## Ejecutar en local

1. Instalá Node.js y configurá MongoDB.
2. Copiá `.env.example` a `backend/.env` y completá las variables necesarias. Para más detalles, consultá [CONFIGURACION.md](CONFIGURACION.md).
3. En una terminal, desde `backend`, ejecutá `npm install` y luego `node index.js`.
4. En otra terminal, desde `frontend`, ejecutá `npm install` y `npm start`.

La app móvil está en `albigol-mobile`; sus pasos de configuración están en `CONFIGURACION.md`.

## Demo online

[Visitar la tienda ALBIGOL](https://albigol-tienda-portfolio-web-169209348.onrender.com)

La demo permite recorrer el catálogo, usar el carrito y probar el checkout. Mercado Pago está configurado con credenciales de prueba: **no procesa cobros reales**. Los correos de actualización de pedidos se envían mediante la API HTTPS de Brevo.

La aplicación web y su API se alojan en Render; los datos del catálogo se guardan en MongoDB Atlas. Las credenciales de los servicios se configuran como variables privadas en Render y no forman parte del repositorio.

## Seguridad para la demo

Este repositorio no incluye claves ni credenciales. No cargues datos reales de clientes ni compartas credenciales. Usá cuentas y medios de pago de prueba para recorrer el checkout.
