# Correo Argentino - API MiCorreo

La API de MiCorreo se utiliza principalmente para cotizar envíos e importarlos en la plataforma de MiCorreo.

Esta API está organizada en torno a REST. Tiene direcciones URL predecibles orientadas a los recursos, acepta solicitudes `form-encoded`, devuelve respuestas `JSON-encoded` y utiliza códigos de respuesta, autenticación y verbos HTTP estándar.

---

## URL Base

Todas las URLs referenciadas en esta documentación corresponden a la siguiente base. La API se sirve exclusivamente a través de **HTTPS**.

* **Ambiente QA (Testing):**
  `https://apitest.correoargentino.com.ar/micorreo/v1`

* **Ambiente Productivo:**
  `https://api.correoargentino.com.ar/micorreo/v1`

---

## Autenticación

La API de MiCorreo utiliza **JWT tokens** para autorizar las solicitudes. Para obtener el token de autorización deberán previamente autenticarse a través de **HTTP Basic Auth**. Las credenciales de acceso deberán ser solicitadas a Correo Argentino para cada uno de los ambientes.

### 1. Obtener Token

**Request:**
```bash
curl -X POST ${BASE_URL}/token -u ${user}:${password}
```

**Response (200 OK):**
```json
{
  "token": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJtYm9mIiwiYXVkIjoiQ29ycmVvIEFyZ2VudGlubyIsIm1lbWJlciBvZiI6Ik1pZGRsZXdhcmUiLCJpc3MiOiJDT1JBU0EiLCJleHAiOjE2NTEwMTg1ODAsIm1hdCI6MTY1MTAwOTU4MCwianRpIjoiMDAxIn0.XTekibPPBVKU-iX1KAKKUZB6NwyGGFsXzVrCB-Cmy8Q",
  "expires": "2022-04-26 21:16:20"
}
```

**Response (401 Unauthorized):**
```json
{
  "code": "401",
  "message": "Unauthorized"
}
```

### 2. Uso del Token

Para consumir el resto de los endpoints deberá enviar la solicitud con el encabezado de autorización `Authorization` (**Bearer Auth**):

```bash
curl -X POST ${BASE_URL}/register \
  -H "Authorization: Bearer eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9..." \
  -H 'Content-Type: application/json' \
  -d '{"firstName":"Juan", "lastName":"Gonzalez"}'
```

> ⚠️ **Seguridad:** Mantenga sus claves secretas y tokens seguros. No comparta sus claves API en repositorios públicos (como GitHub) ni en código ejecutado del lado del cliente.

---

## Errores y Códigos HTTP

Usamos códigos de respuesta HTTP convencionales para indicar el éxito o el fracaso de una solicitud:

* **2xx:** Éxito.
* **4xx:** Error del cliente (parámetros requeridos faltantes, datos inválidos, etc.).
* **5xx:** Error interno en los servidores de Correo Argentino.

**Ejemplo de respuesta de error (404 NOT FOUND):**
```json
{
  "code": "404",
  "message": "Resource not found"
}
```

### Tabla de Códigos de Respuesta

| Código HTTP | Significado | Descripción |
| :--- | :--- | :--- |
| **200** | OK | Todo funcionó como se esperaba. |
| **400** | Bad Request | La solicitud es inaceptable (falta un parámetro obligatorio). |
| **401** | Unauthorized | No se ha proporcionado un token de acceso válido. |
| **402** | Request Failed | Los parámetros enviados son válidos pero la solicitud falló. |
| **403** | Forbidden | El token de acceso no tiene permisos para realizar la solicitud. |
| **404** | Not Found | El recurso solicitado no existe. |
| **409** | Conflict | La solicitud entra en conflicto con otra (uso duplicado de claves). |
| **429** | Too Many Requests | Demasiadas solicitudes en poco tiempo. Se recomienda *exponential backoff*. |
| **50x** | Server Error | Servicio no disponible o error interno del servidor. |

---

## Resumen de Endpoints

* `POST /register`: Registra un usuario nuevo en MiCorreo.
* `POST /users/validate`: Devuelve el ID de un usuario de MiCorreo.
* `GET /agencies`: Devuelve las sucursales de una provincia determinada.
* `POST /rates`: Devuelve la cotización de un envío.
* `POST /shipping/import`: Importa un envío a MiCorreo.

---

## Endpoints en Detalle

### 1. `POST /register`

Registra un nuevo usuario en la plataforma MiCorreo. Hay dos tipos de alta posibles: **Consumidor Final** (DNI) o **Empresa / Monotributista** (CUIT).

#### Parámetros del Body

| Campo | Descripción | Requerido |
| :--- | :--- | :---: |
| `firstName` | Nombre | ☑ |
| `lastName` | Apellido | ☑ (DNI) / ☐ (CUIT) |
| `email` | Dirección de e-mail (no debe existir en MiCorreo)* | ☑ |
| `documentType` | `"DNI"` para consumidor final, `"CUIT"` para monotributistas/empresas | ☑ |
| `documentId` | Número de DNI o CUIT según el campo `documentType` | ☑ |
| `phone` | Número de teléfono fijo | ☐ |
| `cellPhone` | Número de teléfono celular | ☐ |
| `address.streetName` | Nombre de la calle de la dirección | ☑ (DNI) |
| `address.streetNumber` | Altura o número de la dirección | ☑ (DNI) |
| `address.floor` | Piso | ☐ |
| `address.apartment` | Departamento | ☐ |
| `address.locality` | Localidad de la dirección | ☐ |
| `address.city` | Nombre de la ciudad de la dirección | ☑ (DNI) |
| `address.provinceCode` | Código de la provincia de la dirección | ☑ (DNI) |
| `address.postalCode` | Código Postal de la dirección | ☑ (DNI) |

*\* Este servicio no dispone de mecanismo de validación de e-mail.*  
*\*\* Campos marcados como obligatorios para registros con DNI.*

#### Ejemplo Request (Consumidor Final / DNI):
```json
{
  "firstName": "Juan",
  "lastName": "Gonzalez",
  "email": "email@mail.com",
  "password": "123456",
  "documentType": "DNI",
  "documentId": "32471960",
  "phone": "1165446544",
  "cellPhone": "1165446544",
  "address": {
    "streetName": "Vicente Lopez",
    "streetNumber": "448",
    "floor": "1",
    "apartment": "D",
    "locality": "Monte Grande",
    "city": "Esteban Echeverria",
    "provinceCode": "B",
    "postalCode": "B1842ZAB"
  }
}
```

#### Ejemplo Request (Empresa / CUIT):
```json
{
  "firstName": "Juan",
  "lastName": "Gonzalez",
  "email": "email@mail.com",
  "password": "123456",
  "documentType": "CUIT",
  "documentId": "30324719607",
  "phone": "1165446544",
  "cellPhone": "1165446544",
  "address": {
    "streetName": "Vicente Lopez",
    "streetNumber": "448",
    "floor": "1",
    "apartment": "D",
    "locality": "Monte Grande",
    "city": "Esteban Echeverria",
    "provinceCode": "B",
    "postalCode": "B1842ZAB"
  }
}
```

**curl:**
```bash
curl -X POST ${BASE_URL}/register \
  -H "Authorization: Bearer eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9..." \
  -H 'Content-Type: application/json' \
  -d '{"firstName":"Juan", "lastName":"Gonzalez", ...}'
```

#### Respuestas

**Response (200 OK):**
```json
{
  "customerId": "0090000024",
  "createdAt": "2022-04-28 12:08:16.847"
}
```

**Response (402 Error - Email Existente / Error):**
```json
{
  "code": "402",
  "message": "Email existente...."
}
```

---

### 2. `POST /users/validate`

Devuelve el ID de un usuario en MiCorreo enviando sus credenciales de acceso.

#### Parámetros del Body

| Campo | Descripción | Requerido |
| :--- | :--- | :---: |
| `email` | Email registrado | ☑ |
| `password` | Contraseña válida | ☑ |

**curl:**
```bash
curl -X POST ${BASE_URL}/users/validate \
  -H "Authorization: Bearer eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9..." \
  -H 'Content-Type: application/json' \
  -d '{"email":"email2@mail.com", "password": "secret"}'
```

**Response (200 OK):**
```json
{
  "customerId": "0090000025",
  "createdAt": "2021-03-10"
}
```

**Response (404 NOT FOUND):**
```json
{
  "code": "404",
  "message": "Usuario no valido o inexistente"
}
```

---

### 3. `GET /agencies`

Devuelve las sucursales de una provincia determinada.

#### Parámetros de Consulta (Query String)

| Campo | Descripción | Requerido |
| :--- | :--- | :---: |
| `customerId` | Identificador de usuario de MiCorreo | ☐ |
| `provinceCode` | Código de provincia (ej. `"B"`) | ☑ |
| `services` | `"package_reception"`, `"pickup_availability"` | ☐ |

**curl:**
```bash
curl -H "Authorization: Bearer eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9..." \
  "${BASE_URL}/agencies?customerId=0090000025&provinceCode=B"
```

**Response (200 OK):**
```json
[
  {
    "code": "B0107",
    "name": "Monte Grande",
    "manager": "Denardo, Matías Gabriel",
    "email": "sopoficina@correoargentino.com.ar",
    "phone": "(03401) 448396",
    "services": {
      "packageReception": true,
      "pickupAvailability": true
    },
    "location": {
      "address": {
        "streetName": "Vicente Lopez",
        "streetNumber": "448",
        "floor": null,
        "apartment": null,
        "locality": "Monte Grande",
        "city": "Esteban Echeverria",
        "province": "Buenos Aires",
        "provinceCode": "B",
        "postalCode": "B1842ZAB"
      },
      "latitude": "-34.81939997",
      "longitude": "-58.46747615"
    },
    "hours": {
      "sunday": null,
      "monday": { "start": "0930", "end": "1800" },
      "tuesday": { "start": "1000", "end": "1800" },
      "wednesday": { "start": "1000", "end": "1800" },
      "thursday": { "start": "1000", "end": "1800" },
      "friday": { "start": "1000", "end": "1800" },
      "saturday": null,
      "holidays": null
    },
    "status": "ACTIVE"
  }
]
```

**Response (402 Error):**
```json
{
  "code": "402",
  "message": "Customer ID no valido"
}
```

---

### 4. `POST /rates`

Devuelve las cotizaciones de un envío a domicilio o a una sucursal.

#### Parámetros del Body

| Campo | Descripción | Requerido |
| :--- | :--- | :---: |
| `customerId` | Identificador de usuario de MiCorreo | ☑ |
| `postalCodeOrigin` | Código postal de origen | ☑ |
| `postalCodeDestination` | Código postal de destino | ☑ |
| `deliveredType` | `"D"` (Domicilio) o `"S"` (Sucursal). Si se omite, devuelve ambas. | ☐ |
| `dimensions.weight` | Peso en gramos (mínimo 1g, máximo 25000g) | ☑ |
| `dimensions.height` | Alto en cm (máximo 150cm) | ☑ |
| `dimensions.width` | Ancho en cm (máximo 150cm) | ☑ |
| `dimensions.length` | Largo en cm (máximo 150cm) | ☑ |

*Todos los campos del objeto `dimensions` son valores enteros (precisión $10^{-3}$).*

#### Ejemplos de Solicitud y Respuesta

##### Opción A: Envío a Domicilio (`deliveredType: "D"`)
```json
{
  "customerId": "0000550137",
  "postalCodeOrigin": "1757",
  "postalCodeDestination": "1704",
  "deliveredType": "D",
  "dimensions": {
    "weight": 2500,
    "height": 10,
    "width": 20,
    "length": 30
  }
}
```

**Response (200 OK):**
```json
{
  "customerId": "0000550997",
  "validTo": "2022-06-07T10:31:27.881-03:00",
  "rates": [
    {
      "deliveredType": "D",
      "productType": "CP",
      "productName": "Paq.ar Clásico",
      "price": 498.06
    }
  ]
}
```

##### Opción B: Envío a Sucursal (`deliveredType: "S"`)
```json
{
  "customerId": "0000550997",
  "postalCodeOrigin": "1757",
  "postalCodeDestination": "1704",
  "deliveredType": "S",
  "dimensions": {
    "weight": 2500,
    "height": 10,
    "width": 20,
    "length": 30
  }
}
```

**Response (200 OK):**
```json
{
  "customerId": "0000550997",
  "validTo": "2022-06-07T10:31:27.881-03:00",
  "rates": [
    {
      "deliveredType": "S",
      "productType": "CP",
      "productName": "Paq.ar Clásico",
      "price": 398.06
    }
  ]
}
```

##### Opción C: Ambas cotizaciones juntas (sin especificar `deliveredType`)
```json
{
  "customerId": "0000550997",
  "postalCodeOrigin": "1757",
  "postalCodeDestination": "1704",
  "dimensions": {
    "weight": 2500,
    "height": 10,
    "width": 20,
    "length": 30
  }
}
```

**Response (200 OK):**
```json
{
  "customerId": "0000550997",
  "validTo": "2022-06-07T10:31:27.881-03:00",
  "rates": [
    {
      "deliveredType": "D",
      "productType": "CP",
      "productName": "Paq.ar Clásico",
      "price": 498.06
    },
    {
      "deliveredType": "S",
      "productType": "CP",
      "productName": "Paq.ar Clásico",
      "price": 398.06
    }
  ]
}
```

**Response (402 ERROR):**
```json
{
  "code": "402",
  "message": "Cliente FAP no identificado {customerId}"
}
```

---

### 5. `POST /shipping/import`

Importa un paquete/envío a la plataforma de MiCorreo.

#### Parámetros del Body

| Campo | Descripción | Requerido |
| :--- | :--- | :---: |
| `customerId` | Identificador de usuario de MiCorreo | ☑ |
| `extOrderId` | Identificador externo de la Orden | ☑ |
| `orderNumber` | Identificador externo visible en MiCorreo | ☐ |
| `sender` | Objeto con información del remitente | ☐ |
| `sender.name` | Nombre del remitente | ☐ |
| `sender.phone` | Teléfono del remitente | ☐ |
| `sender.cellPhone` | Celular del remitente | ☐ |
| `sender.email` | Correo electrónico del remitente | ☐ |
| `sender.originAddress` | Dirección de origen | ☐ |
| `sender.originAddress.streetName` | Nombre de la calle de origen | ☐ |
| `sender.originAddress.streetNumber` | Número o altura de la calle | ☐ |
| `sender.originAddress.floor` | Piso | ☐ |
| `sender.originAddress.apartment` | Departamento | ☐ |
| `sender.originAddress.city` | Ciudad | ☐ |
| `sender.originAddress.provinceCode` | Código de provincia | ☐ |
| `sender.originAddress.postalCode` | Código Postal | ☐ |
| `recipient` | Objeto con información del Destinatario | ☑ |
| `recipient.name` | Nombre del destinatario | ☑ |
| `recipient.phone` | Teléfono del destinatario | ☐ |
| `recipient.cellPhone` | Celular del destinatario | ☐ |
| `recipient.email` | Correo electrónico del destinatario | ☑ |
| `shipping` | Objeto con la información del envío | ☑ |
| `shipping.deliveryType` | Tipo de entrega: `"D"` (Domicilio) o `"S"` (Sucursal) | ☑ |
| `shipping.agency` | Código de sucursal (Obligatorio si `deliveryType = "S"`) | ☐* |
| `shipping.address.streetName` | Calle de destino | ☑* |
| `shipping.address.streetNumber` | Altura de destino | ☑* |
| `shipping.address.floor` | Piso (máximo 3 caracteres) | ☐ |
| `shipping.address.apartment` | Departamento (máximo 3 caracteres) | ☐ |
| `shipping.address.city` | Ciudad de destino | ☑* |
| `shipping.address.provinceCode` | Código de provincia de destino | ☑* |
| `shipping.address.postalCode` | Código Postal de destino | ☑* |
| `shipping.weight` | Peso en gramos | ☑ |
| `shipping.declaredValue` | Valor declarado del envío | ☑ |
| `shipping.height` | Alto en centímetros | ☑ |
| `shipping.length` | Largo en centímetros | ☑ |
| `shipping.width` | Ancho en centímetros | ☑ |

*\* Los campos de dirección de destino son obligatorios únicamente cuando `shipping.deliveryType` es diferente a `"S"` (es decir, en entrega a Domicilio).*

#### Ejemplos Request

##### Envío a Domicilio:
```json
{
  "customerId": "0005000033",
  "extOrderId": "583358193",
  "orderNumber": "102",
  "sender": {
    "name": null,
    "phone": null,
    "cellPhone": null,
    "email": null,
    "originAddress": {
      "streetName": null,
      "streetNumber": null,
      "floor": null,
      "apartment": null,
      "city": null,
      "provinceCode": null,
      "postalCode": null
    }
  },
  "recipient": {
    "name": "Aa cc",
    "phone": "",
    "cellPhone": "",
    "email": "username@mail.com"
  },
  "shipping": {
    "deliveryType": "D",
    "agency": null,
    "address": {
      "streetName": "Bb",
      "streetNumber": "1234",
      "floor": "",
      "apartment": "",
      "city": "Buenos Aires",
      "provinceCode": "B",
      "postalCode": "1425"
    },
    "weight": 1000,
    "declaredValue": 500.00,
    "height": 20,
    "length": 40,
    "width": 20
  }
}
```

##### Envío a Sucursal:
```json
{
  "customerId": "0005000033",
  "extOrderId": "583358194",
  "orderNumber": "103",
  "sender": {
    "name": null,
    "phone": null,
    "cellPhone": null,
    "email": null,
    "originAddress": {
      "streetName": null,
      "streetNumber": null,
      "floor": null,
      "apartment": null,
      "city": null,
      "provinceCode": null,
      "postalCode": null
    }
  },
  "recipient": {
    "name": "Aa cc",
    "phone": "",
    "cellPhone": "",
    "email": "username@mail.com"
  },
  "shipping": {
    "deliveryType": "S",
    "agency": "E0000",
    "address": {
      "streetName": "Bb",
      "streetNumber": "1234",
      "floor": "",
      "apartment": "",
      "city": "Buenos Aires",
      "provinceCode": "B",
      "postalCode": "1425"
    },
    "weight": 1000,
    "declaredValue": 500.00,
    "height": 20,
    "length": 40,
    "width": 20
  }
}
```

#### Respuestas

**Response (200 OK):**
```json
{
  "createdAt": "2022-06-07T16:15:04.996-03:00"
}
```

**Response (402 Error):**
```json
{
  "code": "402",
  "message": "Error ..."
}
```

#### Mensajes Frecuentes de Error (WCP)

* La orden ya fue importada con anterioridad.
* Peso no valido
* Tipo de entrega invalido
* Verifique la sucursal de destino
* Tipo de encomienda [TENC] no valida
* El peso debe ser mayor a 0
* El peso excede el maximo permitido para el producto
* No se encontro datos de remitente id :....
* El codigo Postal del emisor debe tener valor.
* La provincia del emisor debe tener valor.
* La provincia es invalida.
* El alto debe estar entre 0 y 255.
* El ancho debe estar entre 0 y 255.
* El largo debe estar entre 0 y 255.

---

## Tabla de Códigos de Provincias (`provinceCode`)

| Código | Provincia / Jurisdicción |
| :---: | :--- |
| **A** | Salta |
| **B** | Provincia de Buenos Aires |
| **C** | Ciudad Autónoma de Buenos Aires (CABA / Capital Federal) |
| **D** | San Luis |
| **E** | Entre Ríos |
| **F** | La Rioja |
| **G** | Santiago del Estero |
| **H** | Chaco |
| **J** | San Juan |
| **K** | Catamarca |
| **L** | La Pampa |
| **M** | Mendoza |
| **N** | Misiones |
| **P** | Formosa |
| **Q** | Neuquén |
| **R** | Río Negro |
| **S** | Santa Fe |
| **T** | Tucumán |
| **U** | Chubut |
| **V** | Tierra del Fuego |
| **W** | Corrientes |
| **X** | Córdoba |
| **Y** | Jujuy |
| **Z** | Santa Cruz |
