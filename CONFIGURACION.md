# Configuración local de ALBIGOL

## Web y backend

1. Copiá `.env.example` a `.env` y completá `MONGO_URI`, `JWT_SECRET` y `MP_ACCESS_TOKEN` con los valores de tu entorno. Usá el token `TEST-...` de la aplicación de Mercado Pago para probar compras.
2. Si la configuración del frontend está en otra dirección, copiá `frontend/.env.example` a `frontend/.env` y ajustá `REACT_APP_API_URL`.
3. Iniciá el backend desde `backend` con `node index.js` y el frontend desde `frontend` con `npm start`.

En local, dejá `FRONTEND_URL` y `BACKEND_PUBLIC_URL` vacíos. El checkout mantiene abierta la aplicación y consulta el estado real del pago a Mercado Pago; cuando se aprueba, registra la orden, descuenta el stock y vacía los productos comprados. `FRONTEND_URL` y `BACKEND_PUBLIC_URL` son para cuando el sitio y la API tengan direcciones públicas HTTPS. Al publicar, configurá también `MP_WEBHOOK_SECRET` con la firma secreta de Webhooks de Mercado Pago; la API valida esa firma antes de procesar una notificación.

## Catálogo e imágenes en MongoDB

Los productos, categorías, talles, variantes y cambios de inventario ya se guardan en MongoDB. Las nuevas imágenes de productos y perfiles se guardan en GridFS, dentro de la misma base, y se sirven desde `/media/<id>`. Los archivos antiguos de `backend/uploads` siguen disponibles mientras se realiza la migración.

Para copiar las imágenes antiguas a MongoDB, asegurate de que `MONGO_URI` apunte a la base correcta y que `PUBLIC_API_URL` (o `BACKEND_PUBLIC_URL`) tenga la URL pública de la API cuando el sitio ya esté desplegado. Desde `backend`, primero revisá qué se migraría con `npm run migrate:uploads`; después ejecutá `npm run migrate:uploads -- --apply`. La migración actualiza las rutas en productos, perfiles, carritos y órdenes, y conserva los archivos originales en `backend/uploads` como respaldo.

## App móvil

Copiá `albigol-mobile/.env.example` a `albigol-mobile/.env`. En un teléfono físico, cambiá `EXPO_PUBLIC_API_URL` por la dirección IP local de la computadora en la misma red Wi-Fi. En un emulador Android, usá la dirección de host que corresponda al emulador. Iniciá Expo desde `albigol-mobile` con `npm start`.

La app móvil usa el mismo carrito, checkout y órdenes del backend. Durante una compra, Mercado Pago se abre en el navegador y la app consulta el resultado al volver.

## Variables opcionales

`EMAIL_USER` y `EMAIL_PASS` habilitan el formulario de contacto, los correos de recuperación, los comprobantes de compra, las actualizaciones de postventa y los avisos por cambio de estado del pedido. Para Gmail:

1. Activá la verificación en dos pasos en la cuenta que enviará los correos.
2. En la configuración de seguridad de esa cuenta, creá una contraseña de aplicación para ALBIGOL.
3. Copiá el código de 16 caracteres en `EMAIL_PASS` (sin espacios) y poné en `EMAIL_USER` la misma dirección de Gmail.
4. Si el backend tiene `backend/.env`, actualizá ese archivo; el servidor lo carga antes que el `.env` de la raíz. Reiniciá el backend para que tome las nuevas variables.

El error `535 5.7.8 Username and Password not accepted` significa que Gmail rechazó la autenticación. Revisá que el correo esté bien escrito y que `EMAIL_PASS` sea una contraseña de aplicación vigente, no la contraseña habitual de Gmail. Al cambiar la contraseña de la cuenta, Google puede revocar las contraseñas de aplicación y hay que generar otra. No compartas estas credenciales por el chat ni las subas al repositorio.

`GEMINI_API_KEY` habilita AlbiBot. El inicio con Google necesita las credenciales de Firebase Admin por `GOOGLE_APPLICATION_CREDENTIALS`, `FIREBASE_SERVICE_ACCOUNT_JSON` o credenciales de aplicación configuradas en el sistema.

## Envíos y redes sociales

En Administración → Envíos, cargá los prefijos postales y costos reales de cada zona. El prefijo más específico tiene prioridad; un costo de cero configura envío sin cargo. Hasta que haya una tarifa para el código postal, el checkout no permite pagar y ofrece consultar por WhatsApp.

Los botones sociales empiezan con enlaces genéricos a las páginas principales de cada red. Reemplazalos en `frontend/.env` usando las variables `REACT_APP_INSTAGRAM_URL`, `REACT_APP_FACEBOOK_URL`, `REACT_APP_YOUTUBE_URL` y `REACT_APP_X_URL`, y reiniciá o volvé a compilar el frontend.

No subas `.env`, claves de Mercado Pago, credenciales de Firebase ni contraseñas al repositorio.
