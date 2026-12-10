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

## Demo pública

El archivo `render.yaml` prepara el frontend y la API en Render. En Render, elegí **New → Blueprint** y conectá este repositorio. El blueprint solicita `MONGO_URI` y `FIREBASE_SERVICE_ACCOUNT_JSON`; también genera `JWT_SECRET`. Copiá el JSON desde `backend/config/firebase-service-account.json` directamente a Render. Cargá allí las credenciales; nunca en GitHub ni en el chat.

Para la base, creá un cluster gratuito M0 en MongoDB Atlas, región Virginia, y agregá las direcciones de salida de la API de Render a la lista de acceso de Atlas. La primera publicación agrega tres productos ficticios al catálogo si la base está vacía.

La demo no debe usarse para ventas reales. Los pagos no están habilitados; si querés mostrar el checkout, agregá en Render un `MP_ACCESS_TOKEN` de prueba. El plan gratuito de Render suspende la API después de un período sin actividad y no permite enviar correo por SMTP; por eso la notificación por correo no está habilitada en esta configuración.

## Nota para la demo

Este repositorio no incluye claves ni credenciales. Para una demostración pública, usá datos de prueba y credenciales de sandbox. No cargues datos reales de clientes ni realices compras reales desde una demo de portfolio.
