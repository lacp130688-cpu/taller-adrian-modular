# Taller Adrián — Frontend

Sitio web **estático** (HTML + CSS + JS, sin build system) del Taller Mecánico Automotriz Adrián. Consume la API del backend bajo **JWT** (token en `localStorage`), siguiendo el estilo de la plantilla CarServ (Bootstrap 5 recoloreado, rojo `#D81324` / azul marino `#0B2154`).

## Páginas

| Página | Acceso | Qué hace |
| --- | --- | --- |
| `index.html` | Pública | Landing: hero, servicios, **comentarios de clientes** (reemplaza a "Our Expert Technicians"), contacto |
| `login.html` | Pública | Inicio de sesión; redirige según rol (ADMIN → `admin.html`, CLIENTE → `citas.html`) |
| `registro.html` | Pública | Alta de cliente (`POST /api/auth/register`) |
| `citas.html` | CLIENTE | Reserva de cita en 3 pasos: vehículo (con **subida de foto**), fecha + **selector de franjas disponibles**, descripción/duración |
| `mis-citas.html` | CLIENTE | Listado paginado: editar, eliminar y **descargar el PDF** de cada cita |
| `admin.html` | ADMIN | Panel en 9 pestañas: resumen, citas (máquina de estados + PDF), horarios bloqueados, clientes (con historial), vehículos, servicios (costo + consumo de repuestos), repuestos, inventario (stock + libro mayor), comentarios (moderación) |

## Cómo correr

El `fetch` a la API **no funciona con `file://`** (CORS/origen). Servir por HTTP:

```bash
cd Views
npx serve .          # o: python -m http.server 8080
```

Entrar por `http://localhost:8080`.

## Configuración de la API

La base URL de la API se define en `js/config.js` (`window.API_BASE_URL`), que se carga **antes** de `js/api.js` en todas las páginas. No hay `<script>` inline por página.

Para desarrollo local, cambie esa única línea en `js/config.js` por:

```js
window.API_BASE_URL = 'http://localhost:3000';
```

Al deployar reemplácela por el origen real del backend.

## Sesión (JWT)

- `js/api.js` guarda `taller_token` (JWT), `taller_role` y `taller_user` en `localStorage`.
- Todas las peticiones autenticadas viajan con `Authorization: Bearer <token>`.
- Ante `401`, la sesión se limpia y se redirige a `login.html?expirada=1`.
- `guardPagina(['ADMIN'|'CLIENTE'])` protege las páginas; `admin.html` verifica además el rol contra `GET /api/auth/me`.

## Estructura

```
Views\
├── index.html  login.html  registro.html  citas.html  mis-citas.html  admin.html
├── css\   bootstrap.min.css (recoloreada)  style.css (plantilla)  site.css (propio)
├── js\    api.js (HTTP+sesión)  citas-utils.js  main-site.js  config.js  login.js
│         registro.js  citas.js  mis-citas.js  mis-vehiculos.js  admin.js  comentarios.js
│         core\format.js   models\home-model.js   views\home-view.js   controllers\home-controller.js
├── lib\   wow  easing  waypoints  animate      (libs de la plantilla)
└── img\   activos de la plantilla + favicon.svg
```

## Convenciones

- UI en español argentino; ids/clases/comentarios en inglés.
- Sin emojis como iconos: Font Awesome.
- Las respuestas del backend vienen en `{ success, data, message }`; `API.datos()` normaliza envoltas y payloads planos, y adjunta `meta` como `_meta` para la paginación.
