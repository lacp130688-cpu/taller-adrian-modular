# Taller Mecánico Automotriz Adrián — Sistema web

**Decisión: `taller-adrian-mvc/src/` es la raíz del proyecto y aloja un monolito modular por capas según ADR 002 (`openspec/decisions/002-modular-monolith.md`).** Los servicios viven en `modules/*/application/use-cases/`, los controladores en `modules/*/interfaces/http/controllers/` y el kernel compartido en `domain/`, `application/`, `infrastructure/` e `interfaces/`. `app/api/` contiene 50 adaptadores `route.ts` congelados y `Views/` es el View Worker estático, no páginas React. Los comandos se ejecutan en la raíz del repositorio.

## Mapa de carpetas del diagrama

| Carpeta del diagrama | Ubicación real |
| --- | --- |
| `Controllers/` | `modules/*/interfaces/http/controllers/` — controladores por rebanada, detrás de los adaptadores `app/api/**/route.ts`. |
| `Models/` | `infrastructure/persistence/` — repositorios; los tipos de fila están en `infrastructure/core/supabase/types.ts` y las entidades en `domain/` y `modules/*/domain/`. |
| `Services/` | `modules/*/application/use-cases/` — casos de uso y reglas de negocio. |
| `Core/` | `infrastructure/core/` — `auth/`, `config/`, `errors/`, `supabase/`, `rate-limit.ts`. |
| `Helpers/` | `infrastructure/helpers/` — `utils/`, `validations/`, `pdf/`. |
| `Middleware/` | `interfaces/http/middleware/` — CORS y rate limit. |
| `Views/` | `Views/` — View Worker estático (97 archivos rastreados), no páginas React. |
| `routes/` | `app/api/**/route.ts` — 50 adaptadores que solo re-exportan controladores, equivalente técnico de `routes/web.php` en Laravel. |
| `src/` | raíz del repositorio: `app/`, `application/`, `config/`, `database/`, `domain/`, `infrastructure/`, `interfaces/`, `modules/`, `public/`, `storage/`, `tests/`, `Views/`. |
| `config/`, `database/`, `public/`, `storage/`, `tests/`, `openspec/` | raíz del repositorio. |

Los archivos de nombre fijo que resuelven npm, Next.js, Wrangler, Vitest y OpenNext (`package.json`, `tsconfig.json`, `next.config.mjs`, `wrangler.jsonc`, `open-next.config.ts`, `config/`) están en la raíz del repositorio. No se afirma que no existan carpetas ni archivos del framework.

### Adaptación de los nombres del diagrama

El diagrama usa nombres conceptuales; los nombres reales son estos. Los nombres del diagrama NO existen como archivos y no se crearán: es una decisión deliberada (Fase 9 del changelog), no un descuido.

| Nombre del diagrama | Nombre real en la raíz | Motivo |
| --- | --- | --- |
| `wrangler.toml` | `wrangler.jsonc` (symlink a `config/wrangler.api.jsonc`) | Wrangler 4 + OpenNext 1.15 descubren JSONC y el worker principal es `.open-next/worker.js`; renombrar a `.toml` rompería el descubrimiento. |
| `next.config.ts` | `next.config.mjs` | Next.js 14.2.35 carga ESM; aquí no se compila un config de TypeScript y renombrar a `.ts` rompería el build. |
| capas bajo `app/` | `domain/`, `application/`, `infrastructure/`, `interfaces/` y `modules/*` en la raíz; `app/api/**/route.ts` son adaptadores | ADR 002 describe el monolito modular por capas; los 50 `route.ts` permanecen byte-estables y `Views/` es el View Worker estático (97 archivos rastreados). |

### Checklist de consistencia

- [ ] `taller-adrian-mvc/` contiene solo `src/`, la raíz del proyecto.
- [ ] Las capas `domain/`, `application/`, `infrastructure/`, `interfaces/` y `modules/` están en la raíz; `app/api/` tiene 50 adaptadores `route.ts` congelados.
- [ ] `app/api/**/route.ts` 50, `Views/` 97 archivos rastreados y controladores en `modules/*/interfaces/http/controllers/`.
- [ ] `config/assets.wrangler.jsonc` apunta a `../Views` (los 97 archivos rastreados del worker estático).
- [ ] Los alias `@/...` de `tsconfig.json` resuelven hacia la raíz del repositorio, salvo `@/app/api/*` → `./app/api/*`.
- [ ] `node_modules/` sigue siendo un directorio real (493 entradas); no se movió ni se junctionó.

## Estructura

```
taller-adrian-mvc/
└── src/                              Raíz del proyecto (único hijo)
    ├── app/                          Router de Next.js; api/**/route.ts son 50 adaptadores congelados
    ├── application/                  Errores y lógica de aplicación compartida
    ├── config/                       Config física (Wrangler API, OpenNext, ESLint, Vitest)
    ├── database/  public/  storage/  tests/  openspec/
    ├── domain/                       Contratos y tipos compartidos del dominio
    ├── infrastructure/               Adaptadores y servicios técnicos compartidos
    ├── interfaces/                   Fachadas HTTP compartidas
    ├── modules/                      Rebanadas: */application/use-cases/ y */interfaces/http/controllers/
    ├── Views/                        View Worker estático: 97 archivos rastreados
    ├── node_modules/                 Árbol real de dependencias (directorio en la raíz; lo exige npm)
    ├── middleware.ts                 Adaptador Next.js del middleware
    ├── wrangler.jsonc -> config\wrangler.api.jsonc  Symlink relativo de descubrimiento
    ├── open-next.config.ts           Re-export de config/open-next.config.ts
    ├── .env                          Claves reales (git-ignored)
    └── .env.example                  Plantilla versionada
```

No hay enlace ni directorio `frontend`: los tests protegidos leen `../../../Views/...` directamente, sin cambiar aserciones. El intento histórico de mover el árbol a `vendor/node_modules/` con un junction en la raíz fue revertido porque `next build` vaciaba el árbol (493 → 0 entradas); `vendor/` ya no existe en esta copia y `node_modules/` es un directorio real en la raíz del repositorio.

## Puesta en marcha

### API

Desde la raíz del repositorio (`taller-adrian-mvc/src/`):

```bash
npm install
copy .env.example .env    # completar con las claves reales de Supabase
npm run dev               # http://localhost:3000
```

### View (sitio estático)

Desde la raíz del repositorio (`taller-adrian-mvc/src/`):

```bash
cd Views
npx serve .               # http://localhost:8080
```

La URL de la API se define una sola vez en `Views/js/config.js`, que se carga antes de `js/api.js` en todas las páginas; no hay configuración inline por página.

## Documentación

- `openspec/` — explicación completa del sistema.
- `openspec/diagrams/architecture.md` — mapa de capas y adaptadores del toolchain.
- `config/README.md` — política de configuración y comandos de verificación.
- Guía de conexión a Supabase y prueba end-to-end: ver `D:\Edit\README.md`.

---

## Guía detallada de la API

API REST del **Taller Mecánico Automotriz Adrián**: clientes, vehículos, agenda de citas, órdenes de servicio, catálogo de repuestos e inventario con stock derivado.

Construida con Next.js 14 (App Router) + Supabase (PostgreSQL + Auth + Edge Functions), con capas separadas de repositorios, servicios y validación.

- **Base de la API:** `app/api/**` (50 adaptadores `route.ts`; el manifiesto de Next.js confirma 50 rutas `/api`; la colección documenta 70 peticiones)
- **Lógica de negocio:** `modules/*/application/use-cases/`
- **Acceso a datos:** `infrastructure/persistence/` y `modules/*/infrastructure/repositories/` (PostgREST vía `supabase-js`)
- **Contrato de respuestas:** `{ success, data, message }` / `{ success, error: { code, message, details } }`

---

## Requisitos

| Requisito | Versión | Notas |
| --- | --- | --- |
| Node.js | ≥ 18 (probado en 24) | Requerido por Next.js 14 |
| npm | ≥ 9 | Viene con Node |
| Supabase | proyecto con PostgreSQL | Obligatorio: provee base de datos y Auth |
| Supabase CLI | reciente | Opcional, solo para Edge Functions (`npm install -g supabase` o `npx supabase`) |
| Deno | 2.1+ | Opcional, solo para correr o verificar Edge Functions localmente |

## Configuración

```bash
npm install
cp .env.example .env
```

Luego completa `.env` con las claves reales del proyecto Supabase
(**Project Settings → API**):

| Variable | Dónde se encuentra | Exposición |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL | Pública por diseño |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clave `anon` / `publishable` | Pública por diseño: no expone nada. `anon` fue revocado de `public` y no tiene políticas (migración `0005_blindaje_rls.sql`, RLS en las 9 tablas), así que aún con esta clave, PostgREST devuelve 0 filas por `/rest/v1/` |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave `service_role` / `secret` | **Solo servidor** |
| `ADMIN_BOOTSTRAP_TOKEN` | Generado por vos (`openssl rand -hex 32`) | **Solo servidor**, opcional: protege `POST /api/auth/bootstrap-admin`. Si no está definida, ese endpoint responde `503` y queda deshabilitado, que es el estado correcto una vez creado el primer administrador |

> ⚠️ **La `service_role` key nunca va al frontend.** Omite RLS y da lectura/escritura total sobre todas las tablas. Nunca la importes desde un Client Component, nunca la incluyas en el cuerpo de una respuesta y nunca la commitees. Se usa **solo en el servidor**: en `infrastructure/core/supabase/admin.ts`, en `infrastructure/core/auth/get-user.ts` y en **todos los repositorios** de `infrastructure/persistence/` y `modules/*/infrastructure/repositories/` (el refactor de seguridad de la migración 0005 movió las operaciones de datos del cliente anon a la service role).

Levantar el servidor:

```bash
npm run dev     # desarrollo, http://localhost:3000
npm run build   # build de producción
npm start       # serve del build
npm run lint    # ESLint
```

`.env.example` es la plantilla versionada; `.env` es el archivo real y está en `.gitignore` (patrones `.env` y `.env.*`).

## Esquema de base de datos

Nueve tablas en el esquema `public`. Los tipos de fila están definidos en `infrastructure/core/supabase/types.ts`, con entidades en `domain/` y `modules/*/domain/`; ese conjunto es la **única fuente de verdad** de la forma de los datos que entran y salen de PostgREST.

| Tabla | Columnas |
| --- | --- |
| `cliente` | `id` (PK), `nombre` (requerido, ≤120), `telefono` (≤25, null, **único**: índice `cliente_telefono_unico_uidx` sobre `btrim(telefono)`; restricción directa UNIQUE presente en vivo, nombre sin verificar), `email` (≤255, null, **único**: índice `cliente_email_unico_uidx` sin distinción de mayúsculas y restricción directa `cliente_email_unico`), `direccion` (≤255, null), `auth_uid` (UUID null → `auth.users`, la liga entre cuenta y fila), `created_at` |
| `vehiculo` | `id` (PK), `id_cliente` (FK → `cliente`), `placa` (requerido, ≤20, **única**: índice `vehiculo_placa_unica_uidx`, insensible a mayúsculas y a espacios invisibles, más la restricción directa `vehiculo_placa_unica`), `marca` (≤80, null), `modelo` (≤80, null), `anio` (int, null), `color` (catálogo cerrado de 25 valores, null), `foto_url` (URL pública de Storage, null; el binario **nunca** vive en la BD), `created_at` |
| `cita_mecanica` | `id` (PK), `id_vehiculo` (FK → `vehiculo`), `fecha` (`date`), `hora` (`time`), `duracion_minutos` (int, default 60, 60–480), `descripcion` (≤500, null), `estado` (`PROGRAMADA` \| `ATENDIDA` \| `CANCELADA`, default `PROGRAMADA`), `created_at` |
| `servicio_mecanico` | `id` (PK), `id_vehiculo` (FK → `vehiculo`), `id_cita` (FK → `cita_mecanica`, null, **UNIQUE** parcial → una orden por cita; `null` = orden cargada a mano), `descripcion` (≤500, null), `mano_obra` (`numeric`, default 0), `tiempo_trabajo` (`numeric`, default 0), `fecha` (`date`), `created_at` |
| `repuesto_insumo` | `id` (PK), `nombre` (requerido, ≤120, **único**), `tipo` (taxonomía por sistema del vehículo: `FRENOS` \| `MOTOR` \| `SUSPENSION_DIRECCION` \| `TRANSMISION` \| `ELECTRICO_ILUMINACION` \| `FILTROS` \| `ACEITES_LUBRICANTES` \| `REFRIGERACION` \| `CARROCERIA` \| `INSUMOS` \| `OTROS`), `marca` (≤80, null), `unidad_medida` (≤30, null), `stock_minimo` (int, default 0), `precio_compra` (`numeric`), `precio_venta` (`numeric`), `created_at` |
| `consumo` | `id` (PK), `id_servicio` (FK → `servicio_mecanico`), `id_repuesto` (FK → `repuesto_insumo`), `cantidad` (int > 0), `precio_unitario` (`numeric`, **congelado**), `created_at` |
| `movimiento_inventario` | `id` (PK), `id_repuesto` (FK → `repuesto_insumo`), `tipo` (`ENTRADA` \| `SALIDA`), `cantidad` (int > 0), `fecha` (`timestamptz`, default `now()`), `motivo` (TEXT null; nota de auditoría solo para movimientos compensatorios del sistema), `created_at` |
| `horario_bloqueado` | `id` (PK), `fecha` (`date`), `hora_inicio` (`time`), `hora_fin` (`time`), `motivo` (≤255, null), `created_at`; **UNIQUE** `(fecha, hora_inicio)` |
| `comentario` | `id` (PK), `id_cliente` (FK → `cliente`), `calificacion` (int 1–5, CHECK), `comentario` (2–1000), `created_at` |

> **Unicidad en la base de datos.** Los índices de expresión `cliente_email_unico_uidx` (`lower(btrim(translate(...)))`), `vehiculo_placa_unica_uidx` (`upper(btrim(translate(...)))`) y `cliente_telefono_unico_uidx` (`btrim(telefono)`) son los árbitros reales: normalizan mayúsculas y espacios, y son parciales (`WHERE ... IS NOT NULL`) en `email` y `telefono`. Las migraciones 0022 y 0023 los reafirman: 0022 creó los tres índices (los dos primeros ya estaban en 0013 y 0009) y 0023 añadió las restricciones directas `cliente_email_unico` y `vehiculo_placa_unica`, que son respaldos redundantes a nivel de bytes y las que hacen que el Table Editor de Supabase muestre la insignia *Unique*. El teléfono también tiene una restricción UNIQUE directa en vivo, pero no figura en ninguna migración y su nombre exacto no está verificado. 0022 revirtió de forma explícita la decisión de 0015, que permitía compartir teléfonos: desde entonces, los números repetidos se rechazan con `23505`. No hay registro de migraciones aplicadas; se ejecutan manualmente.

**El stock no es una columna.** Se deriva en cada lectura como `SUM(ENTRADA) - SUM(SALIDA)` sobre `movimiento_inventario` (`infrastructure/helpers/utils/stock.ts`). Por eso el libro mayor es append-only y no tiene endpoints de actualización.

> ⚠️ **El esquema está asumido, no generado.** `infrastructure/core/supabase/types.ts` se escribió antes de que existieran las claves reales de Supabase. Cuando el proyecto esté provisionado, regeneralo y reconciliá cualquier diferencia:
>
> ```bash
> npx supabase gen types typescript --project-id <project-ref> --schema public
> ```
>
> Los puntos con más probabilidad de desvío están marcados con comentarios `ASSUMPTION:` en ese archivo: `cita_mecanica.estado` está tipado como unión aunque la columna sería `text`, y `repuesto_insumo.stock_minimo` se asumió con default pero sin `NOT NULL`.

## Autenticación

Hay dos formas de nacer una cuenta, y ninguna delega el rol en el cliente: **el rol siempre lo decide el servidor**.

### 1. Registrar un cliente (público)

`POST /api/auth/register` es el alta pública de **clientes**. Crea el usuario en Supabase Auth con `app_metadata.role = CLIENTE` y, en el mismo flujo, inserta la fila `cliente` vinculada por `auth_uid`. Si la fila falla, la cuenta recién creada se elimina (acción compensatoria): nunca queda una cuenta huérfana sin perfil.

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"nombre":"Maria Gonzalez","telefono":"+54 11 5555-1234","email":"maria@example.com","password":"Cliente2026"}'
```

| Campo | Regla |
| --- | --- |
| `nombre` | obligatorio, ≥ 2 caracteres |
| `telefono` | obligatorio, ≥ 7 caracteres (el taller tiene que poder llamar al cliente) |
| `email` | obligatorio, formato válido |
| `password` | obligatorio, ≥ 6 caracteres |

El esquema es `.strict()`: mandar `role`, `auth_uid`, `id_cliente` o `email_confirm` devuelve `400`. Respuestas: `201 { email, id, id_cliente }`, `409` si el correo ya está registrado, `400` si la contraseña es corta.

### 2. Crear el primer administrador (`bootstrap-admin`)

Desde que el registro público existe, un endpoint sin token que creara ADMIN sería un hueco de escalamiento de privilegios. Por eso el primer (y cada) administrador se crea por `POST /api/auth/bootstrap-admin`, protegido por un secreto compartido: la variable de entorno **`ADMIN_BOOTSTRAP_TOKEN`**.

```bash
# .env
ADMIN_BOOTSTRAP_TOKEN=<openssl rand -hex 32>

# Alta del dueño del taller
curl -X POST http://localhost:3000/api/auth/bootstrap-admin \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@talleradrian.com","password":"Taller2026","nombre":"Adrian Lopez","telefono":"+54 11 5555-0000","token":"<ADMIN_BOOTSTRAP_TOKEN>"}'
```

Orden de controles, deliberado:

| Paso | Condición | Respuesta |
| --- | --- | --- |
| 1 | `ADMIN_BOOTSTRAP_TOKEN` no definida o vacía | `503` "no configurado" (estado permanente deseado: el endpoint queda **deshabilitado**) |
| 2 | `token` ausente o incorrecto | `403` "Token de bootstrap inválido" |
| 3 | Schema estricto inválido | `400` |
| 4 | Todo correcto | `201 { email, id, id_cliente, role: "ADMIN" }` |

El token se compara con `SHA-256` + `timingSafeEqual`, nunca con un `!==`, para que el tiempo de respuesta no filtre el secreto byte a byte. El `role` está fijado en el handler: no se lee del body. **Operación recomendada: crear el admin y borrar `ADMIN_BOOTSTRAP_TOKEN` de `.env`.** Mientras exista, cualquiera que conozca el token puede mintear administradores; sin la variable, el `503` es exactamente el estado correcto.

> ⚠️ **En Cloudflare, borrar el secret no alcanza.** El build hornea el contenido de `.env` dentro del bundle (`.open-next/cloudflare/next-env.mjs`) y ese valor gana: tras `wrangler secret delete` el endpoint sigue `403`. Para deshabilitarlo en producción hay que quitar el token de `.env`, reconstruir (`npx opennextjs-cloudflare build`) y **volver a desplegar**. Receta completa y verificación en `openspec/diagrams/deployment.md` → *Bootstrap de administrador (gotcha verificado)*.

### 3. Iniciar sesión

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@talleradrian.com","password":"Taller2026"}'
```

Devuelve `data.session.access_token` **y** `data.user_role` (`ADMIN` / `CLIENTE`, leído de `app_metadata` con fallback `CLIENTE`), para que la UI ramifique en el primer viaje sin una segunda llamada a `/api/auth/me`. "Correo desconocido" y "contraseña incorrecta" responden **exactamente igual** (401) para no convertir el endpoint en un oráculo de cuentas existentes. La verificación de contraseña pasa por el cliente **anon**, nunca por la service role: con la service role cualquier password entraría.

### 4. Autorización

Todos los endpoints autenticados leen la cabecera:

```http
Authorization: Bearer <access_token>
```

`infrastructure/core/auth/get-user.ts` valida el token contra Supabase con el cliente **admin** (no el anon: la validación con la anon key queda sujeta a los grants y RLS del propio proyecto) y reduce el usuario a `{ userId, email, role }`. `infrastructure/core/auth/own.ts` da el paso siguiente para los endpoints de autoservicio: resuelve la fila `cliente` ligada por `auth_uid` (`idCliente`), y sus variantes estrictas `requireClienteActual` / `requireClienteId` son las que usan `/api/mis-*`.

| Rol | Puede hacer |
| --- | --- |
| `ADMIN` | CRUD completo de clientes, vehículos, citas, servicios, consumos, repuestos e inventario; horarios bloqueados; moderación de comentarios; fotos y PDF de cualquier registro |
| `CLIENTE` | **Solo lo suyo**: `GET/PATCH /api/clientes/me`, `/api/mis-vehiculos`, `/api/mis-citas`, `GET /api/citas/disponibilidad`, subir/borrar la foto de **sus** vehículos, `GET /api/citas/{id}/pdf` de **sus** citas, `POST /api/comentarios`, más las lecturas de stock (`GET /api/inventario`, `GET /api/inventario/movimientos`, `GET /api/inventario/stock/{id}`) |
| Sin token | `POST /api/auth/register`, `POST /api/auth/bootstrap-admin`, `POST /api/auth/login`, `GET /api/comentarios` |

Dos decisiones de diseño que se repiten en todo el autoservicio:

- **La propiedad se resuelve desde el JWT, nunca desde el path.** Un CLIENTE no tiene endpoints con `{id}` de cliente/vehículo/cita "ajeno": el id sale de `cliente.auth_uid`. Donde hay `{id}` propio (`/api/mis-*`), un registro de otro cliente responde **404 con el mismo mensaje** que uno inexistente, porque un 403 confirmaría el id y convertiría el endpoint en un scanner de la base.
- **401 vs 403 no se colapsan.** 401 = "iniciá sesión" (o no tenés perfil vinculado), 403 = "estás autenticado pero no podés" (rol equivocado, o menos de 2 citas atendidas para comentar).

El rol sale de `app_metadata.role` con fallback a `user_metadata.role`, normalizado en mayúsculas. Un rol ausente o desconocido se resuelve como `null` y **nunca** como ADMIN.

| Situación | Respuesta |
| --- | --- |
| Sin token, esquema incorrecto, token expirado o inválido | `401 UNAUTHORIZED` (los tres casos idénticos a propósito) |
| Token válido pero rol no permitido | `403 FORBIDDEN` |
| CLIENTE sin fila `cliente` vinculada en un endpoint de autoservicio | `401` con "Debe iniciar sesión como cliente" (o `404` en `/api/clientes/me`, que es quien puede explicar el arreglo) |

## Endpoints

69 operaciones sobre 50 route files. La colección Postman lista **70** peticiones porque `GET /api/vehiculos?id_cliente=N` se documenta como variante propia del mismo handler. `id` es un entero positivo: un valor no numérico devuelve `400`, nunca llega a la base. La columna *Rol* es el mínimo que exige el handler; un token de rol superior siempre pasa.

### Auth — `/api/auth`

| Método | Ruta | Descripción | Rol |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Alta pública de un cliente → `201 { email, id, id_cliente }` | Público |
| POST | `/api/auth/bootstrap-admin` | Crea un ADMIN con el secreto `ADMIN_BOOTSTRAP_TOKEN` → `201` | Público + token |
| POST | `/api/auth/login` | Credenciales → `session.access_token` y `user_role` | Público |
| POST | `/api/auth/logout` | Revoca el token presentado en el servidor | Autenticado |
| GET | `/api/auth/me` | `{ userId, email, role }`, más `{ id_cliente, nombre, telefono }` si es CLIENTE con perfil | Autenticado |

### Mi perfil — `/api/clientes/me`

| Método | Ruta | Descripción | Rol |
| --- | --- | --- | --- |
| GET | `/api/clientes/me` | Devuelve la fila `cliente` del propio usuario | CLIENTE |
| PATCH | `/api/clientes/me` | Actualización parcial de `nombre`, `telefono`, `email`, `direccion` | CLIENTE |

El rol y el id salen del JWT: aquí no hay `{id}` que adivinar. Sin token o con rol ADMIN → `401`; CLIENTE sin fila vinculada → `404 "Perfil de cliente no encontrado"` con el detalle que indica registrarse de nuevo. `PATCH` es `.strict()`: `id`, `auth_uid` y `created_at` devuelven `400`, así nadie reapunta su cuenta a la fila de otro.

### Mis vehículos — `/api/mis-vehiculos`

| Método | Ruta | Descripción | Rol |
| --- | --- | --- | --- |
| GET | `/api/mis-vehiculos` | Lista paginada de los vehículos propios | CLIENTE |
| POST | `/api/mis-vehiculos` | Registra un vehículo propio (201); `id_cliente` lo inyecta el servicio | CLIENTE |
| GET | `/api/mis-vehiculos/{id}` | Obtiene un vehículo propio | CLIENTE |
| PATCH | `/api/mis-vehiculos/{id}` | Parcial sobre `placa`, `marca`, `modelo`, `anio`, `color` | CLIENTE |
| DELETE | `/api/mis-vehiculos/{id}` | Borrado duro (204) | CLIENTE |

Un vehículo ajeno y uno inexistente responden **el mismo** `404 "Vehículo no encontrado"`: un `403` confirmaría el id y el endpoint se volvería un scanner de la flota del taller. `PATCH` rechaza `id_cliente` con `400` (el vehículo no se regala a otra cuenta) y `foto_url` con `400` por el esquema estricto: la foto tiene su propio flujo.

### Mis citas — `/api/mis-citas`

| Método | Ruta | Descripción | Rol |
| --- | --- | --- | --- |
| GET | `/api/mis-citas` | Lista paginada de las citas de los vehículos propios | CLIENTE |
| POST | `/api/mis-citas` | Reserva una cita sobre un vehículo propio (201) | CLIENTE |
| GET | `/api/mis-citas/{id}` | Obtiene una cita propia | CLIENTE |
| PATCH | `/api/mis-citas/{id}` | Reprograma: solo `fecha`, `hora`, `descripcion`, `duracion_minutos` | CLIENTE |
| DELETE | `/api/mis-citas/{id}` | Borrado duro (204) | CLIENTE |

El `id_vehiculo` del `POST` debe pertenecer al llamador, y un vehículo ajeno responde el mismo `404` que uno inexistente. El `PATCH` rechaza con `400` el `estado` (la máquina de estados es del mecánico) y el `id_vehiculo` (movería la cita a un vehículo que la comprobación de propiedad nunca vio). Las reglas de franja corren sobre los valores efectivos: por esta ruta tampoco se esquiva una doble reserva.

### Clientes — `/api/clientes`

| Método | Ruta | Descripción | Rol |
| --- | --- | --- | --- |
| GET | `/api/clientes` | Lista paginada de clientes | ADMIN |
| POST | `/api/clientes` | Crea un cliente (201) | ADMIN |
| GET | `/api/clientes/{id}` | Obtiene un cliente | ADMIN |
| PATCH | `/api/clientes/{id}` | Actualización parcial | ADMIN |
| DELETE | `/api/clientes/{id}` | Borrado duro (204) | ADMIN |
| GET | `/api/clientes/{id}/historial` | `{ cliente, vehiculos, citas, servicios }` del cliente | ADMIN |

### Vehículos — `/api/vehiculos`

| Método | Ruta | Descripción | Rol |
| --- | --- | --- | --- |
| GET | `/api/vehiculos` | Lista paginada; con `?id_cliente=N` devuelve un array plano de ese cliente | ADMIN |
| POST | `/api/vehiculos` | Crea un vehículo (201) | ADMIN |
| GET | `/api/vehiculos/{id}` | Obtiene un vehículo | ADMIN |
| PATCH | `/api/vehiculos/{id}` | Actualización parcial | ADMIN |
| DELETE | `/api/vehiculos/{id}` | Borrado duro (204) | ADMIN |
| GET | `/api/vehiculos/{id}/historial` | `{ vehiculo, citas, servicios, consumos }` del vehículo | ADMIN |
| POST | `/api/vehiculos/{id}/foto` | Sube la foto (multipart, campo `foto`) → `200 { foto_url }` | ADMIN, CLIENTE dueño |
| DELETE | `/api/vehiculos/{id}/foto` | Elimina la foto → `200 { foto_url: null }` | ADMIN, CLIENTE dueño |

`foto_url` no se puede escribir por `PATCH`: `.strict()` la rechaza y el único camino es el endpoint de foto.

#### Fotos de vehículos

`multipart/form-data` con el campo obligatorio `foto`. El binario **nunca** entra en la base de datos: se sube al bucket `vehiculos` de Supabase Storage y solo se persiste la URL pública en `vehiculo.foto_url`.

| Regla | Respuesta |
| --- | --- |
| Archivo ausente o no `File` | `400 "Se requiere un archivo 'foto' en multipart/form-data"` |
| Más de 5 MB (`MAX_FOTO_BYTES`) | `400` indicando el máximo en MB |
| Tipo distinto de `image/jpeg`, `image/png` o `image/webp` | `400 "Formato de imagen no válido. Use JPEG, PNG o WebP"` |
| Vehículo de otro cliente (rol CLIENTE) | `403 FORBIDDEN` |

Si ya existía foto, la anterior se borra del storage antes de escribir la nueva. El borrado parsea el path desde la URL guardada; si la URL no es reconocible el archivo viejo queda huérfano, trade-off documentado de guardar solo `foto_url`. El `DELETE` limpia el archivo **y** la columna.

No hay `GET` de foto: la URL pública se sirve desde Storage con el `vehiculo` que ya la trae.

### Citas — `/api/citas`

| Método | Ruta | Descripción | Rol |
| --- | --- | --- | --- |
| GET | `/api/citas` | Lista paginada; `?estado=PROGRAMADA\|ATENDIDA\|CANCELADA` opcional | ADMIN |
| POST | `/api/citas` | Agenda una cita (201) con las reglas de franja | ADMIN |
| GET | `/api/citas/conteo` | `{ total }`, o `{ total, estado }` con `?estado=` | ADMIN |
| GET | `/api/citas/disponibilidad` | Franjas libres del día; `?fecha=YYYY-MM-DD` obligatorio | Autenticado (cualquier rol) |
| GET | `/api/citas/{id}` | Obtiene una cita | ADMIN |
| PATCH | `/api/citas/{id}` | Actualización parcial (también acepta `estado`) | ADMIN |
| POST | `/api/citas/{id}/estado` | Transición de estado con `{ "estado": "ATENDIDA" }`; pasar a `ATENDIDA` genera la orden de servicio de la cita (una sola vez) | ADMIN |
| DELETE | `/api/citas/{id}` | Borrado duro (204) | ADMIN |
| GET | `/api/citas/{id}/pdf` | Comprobante en PDF (binario) | ADMIN, CLIENTE dueño |

#### Franjas, disponibilidad y bloqueos

La agenda es una grilla fija: de `HORA_APERTURA` (09:00) a `HORA_CIERRE` (18:00) en pasos de `FRANJA_MINUTOS` (60) → **9 franjas**, de 09:00 a 17:00 (`infrastructure/core/config/horario.ts`).

Ese horario no es sólo la forma de la grilla: el `POST` y el `PATCH` de citas **rechazan con 400** cualquier franja que empiece antes de la apertura o que termine después del cierre, aunque no choque con ninguna otra cita. La alineación a la grilla sí es blanda — 09:30 se acepta —, así que la única regla dura es la ventana. Una cita `CANCELADA` no ocupa nada y no pasa por este chequeo.

`GET /api/citas/disponibilidad?fecha=2026-10-15` responde:

```json
{
  "fecha": "2026-10-15",
  "franjas": [
    { "hora": "09:00", "disponible": true },
    { "hora": "10:00", "disponible": false, "motivo": "reservada" },
    { "hora": "11:00", "disponible": false, "motivo": "bloqueada" }
  ]
}
```

- `fecha` es obligatoria y se valida contra el calendario: ausente, mal formada o `2026-02-31` → `400`.
- Cualquier token autenticado la puede leer, ADMIN o CLIENTE: la pantalla de reserva necesita la lista **antes** de que exista una cita.
- `motivo` solo aparece cuando `disponible` es `false`: `reservada` (una cita activa, es decir no `CANCELADA`, cuya duración ocupa la franja) o `bloqueada` (un `horario_bloqueado` que la tapa). La misma regla de solapimiento arma la lista que después juzga una reserva nueva.

Al crear o reprogramar una cita, `asegurarFranjaLibre` hace dos chequeos **en ese orden**, para que el mensaje más accionable gane cuando aplican ambos:

1. ¿Choca con una cita activa? → `409 HORARIO_OCUPADO`, con el detalle listando cada conflicto (`Cita #7: 2026-10-15 10:00, duración 60 min.`).
2. ¿Cae dentro de un `horario_bloqueado`? → `409 HORARIO_BLOQUEADO`, con la franja pedida y la indicación de consultar la disponibilidad.

Los dos son `409` pero con `code` distinto: un cliente puede ramificar sin parsear el mensaje en español.

Bloquear un horario **no cancela** las citas ya creadas dentro del rango: solo impide reservas nuevas y hace que esas franjas aparezcan como `bloqueada`.

#### PDF de la cita

`GET /api/citas/{id}/pdf` es el único endpoint que **no** responde con el envelope `{ success, data, message }`: devuelve `application/pdf` en binario con `Content-Disposition: inline; filename="cita-{id}.pdf"`, así que hay que tratarlo como archivo y no como JSON. El comprobante repite en el pie `Recibo interno sin validez fiscal`.

Acceso: ADMIN, o CLIENTE cuyo vehículo sea el de esa cita (el dueño se resuelve por `vehiculo.id_cliente`, nunca por un id enviado). Un `id` no numérico sigue devolviendo `400` antes de tocar el generador.

### Horarios bloqueados — `/api/horarios-bloqueados`

| Método | Ruta | Descripción | Rol |
| --- | --- | --- | --- |
| GET | `/api/horarios-bloqueados` | Lista paginada, orden cronológico | ADMIN |
| POST | `/api/horarios-bloqueados` | Cierra un rango (201) | ADMIN |
| GET | `/api/horarios-bloqueados/{id}` | Obtiene un bloqueo | ADMIN |
| PATCH | `/api/horarios-bloqueados/{id}` | Actualización parcial (la validación de rango corre sobre el merge) | ADMIN |
| DELETE | `/api/horarios-bloqueados/{id}` | Borrado duro (204) | ADMIN |

Reglas de `crear`: `hora_fin` debe ser posterior a `hora_inicio` (`400` en español, nunca un error crudo de Postgres) y la fecha debe ser actual o futura (`400 "La fecha del bloqueo debe ser actual o futura"`). Dos bloqueos con la misma `(fecha, hora_inicio)` pisan la restricción `UNIQUE` y responden `409`, que es la respuesta correcta para un doble submit. `PATCH` valida el rango sobre la fila guardada más el payload, porque el esquema parcial por sí solo no ve que una `hora_fin` nueva colapsaría contra la `hora_inicio` almacenada.

### Comentarios — `/api/comentarios`

| Método | Ruta | Descripción | Rol |
| --- | --- | --- | --- |
| GET | `/api/comentarios` | Testimonios públicos, paginados, más recientes primero | Público (sin token) |
| POST | `/api/comentarios` | Publica una reseña (201) | CLIENTE con ≥ 2 citas `ATENDIDA` |
| DELETE | `/api/comentarios/{id}` | Borrado duro, moderación (204) | ADMIN |

La reseña es la regla del taller hecha ejecutable: **"para hacer un comentario, si o si el cliente debería tener un mínimo de 2 citas previas ya hechas."**

- El `GET` es público a propósito (la landing muestra reseñas a visitantes sin sesión) y proyecta `id, calificacion, comentario, nombre_cliente, created_at`: la superficie pública **nunca** aprende qué cuenta escribió qué.
- El `POST` valida el body primero (`calificacion` 1–5, `comentario` 2–1000, `.strict()`) y recién después evalúa la puerta, para que un body malformado siempre sea `400` aunque el historial también esté corto.
- Menos de 2 citas atendidas → `403 FORBIDDEN "No puedes comentar todavía"` con el detalle que dice exactamente qué falta. Es `403` y no `400`: la petición está bien formada y autenticada, el cliente simplemente aún no califica.
- `id_cliente` nunca se lee del body: sale del JWT. El umbral vive en `CITAS_ATENDIDAS_MINIMAS` (`modules/comentario/application/use-cases/comentario.service.ts`), no inline, para que el mensaje y la comparación no puedan divergir.
- No hay `PATCH` de comentario: moderar es borrar, no editar.

### Servicios — `/api/servicios`

| Método | Ruta | Descripción | Rol |
| --- | --- | --- | --- |
| GET | `/api/servicios` | Lista paginada de órdenes de servicio | ADMIN |
| POST | `/api/servicios` | Crea una orden (201) | ADMIN |
| GET | `/api/servicios/{id}` | Obtiene una orden | ADMIN |
| PATCH | `/api/servicios/{id}` | Actualización parcial | ADMIN |
| DELETE | `/api/servicios/{id}` | Borrado duro (204) | ADMIN |
| GET | `/api/servicios/{id}/costo` | `{ mano_obra, total_materiales, precio_unitario_promedio, total_servicio }` | ADMIN |
| GET | `/api/servicios/{id}/consumos` | Materiales aplicados, con `repuesto_nombre` desnormalizado | ADMIN |
| POST | `/api/servicios/{id}/consumos` | Registra consumo + SALIDA en el libro mayor (201) | ADMIN |

### Consumos — `/api/consumos`

| Método | Ruta | Descripción | Rol |
| --- | --- | --- | --- |
| PATCH | `/api/consumos/{id}` | Ajusta cantidad y/o repuesto | ADMIN |
| DELETE | `/api/consumos/{id}` | Borrado duro (204) | ADMIN |

No existe `POST /api/consumos`: la creación vive bajo `/api/servicios/{id}/consumos`, que es el único lugar capaz de coordinar la línea de consumo con su movimiento de stock.

### Repuestos — `/api/repuestos`

| Método | Ruta | Descripción | Rol |
| --- | --- | --- | --- |
| GET | `/api/repuestos` | Lista paginada del catálogo | ADMIN |
| POST | `/api/repuestos` | Crea un ítem (201) | ADMIN |
| GET | `/api/repuestos/{id}` | Obtiene un ítem | ADMIN |
| PATCH | `/api/repuestos/{id}` | Actualización parcial | ADMIN |
| DELETE | `/api/repuestos/{id}` | Borrado duro (204) | ADMIN |
| GET | `/api/repuestos/{id}/movimientos` | Todos los movimientos del repuesto, sin paginar | ADMIN |

### Inventario — `/api/inventario`

| Método | Ruta | Descripción | Rol |
| --- | --- | --- | --- |
| GET | `/api/inventario` | Catálogo completo con `stock_actual` y `stock_bajo`, sin paginar | ADMIN, CLIENTE |
| GET | `/api/inventario/movimientos` | Libro mayor paginado; `?id_repuesto=N` opcional | ADMIN, CLIENTE |
| GET | `/api/inventario/stock/{id}` | Stock derivado de un repuesto | ADMIN, CLIENTE |
| POST | `/api/inventario/entradas` | Agrega un movimiento ENTRADA (201) | ADMIN |
| POST | `/api/inventario/salidas` | Agrega un movimiento SALIDA (201), 409 sin stock | ADMIN |

### Paginación

Los endpoints paginados aceptan:

| Parámetro | Alias | Default | Notas |
| --- | --- | --- | --- |
| `limit` | `pageSize` | 50 | Recortado a un máximo de 100 |
| `offset` | `page` (base 1) | 0 | Gana `offset` si viene presente |

`limit=0` desactiva la paginación y devuelve todo. Un valor mal formado (`?limit=abc`) degrada al default en lugar de romper el endpoint. La respuesta incluye siempre `meta` con los valores **realmente aplicados**, que no son necesariamente los pedidos:

```json
{ "data": [ ... ], "meta": { "total": 1, "limit": 10, "offset": 0 } }
```

`GET /api/inventario`, `GET /api/inventario/stock/{id}`, `GET /api/vehiculos?id_cliente=N`, `GET /api/repuestos/{id}/movimientos` y `GET /api/.../historial` devuelven arrays planos a propósito: son conjuntos acotados o costos derivados, donde paginar solo obligaría al cliente a paginar.

## Reglas de negocio

Implementadas en `modules/*/application/use-cases/` y `infrastructure/helpers/utils/`. Estas son las que los casos de uso hacen ejecutables:

- **Placa única.** No se registra dos veces la misma placa → `409 CONFLICT` ("La placa ya está registrada").
- **Identificadores únicos.** Email de cliente (comparación sin distinguir mayúsculas, con wildcards de `LIKE` escapados), teléfono y nombre de repuesto también son únicos → `409`. Para `email`, `telefono` y `placa`, la comprobación de la app solo entrega el mensaje amigable: la base de datos es el árbitro final mediante 0022 y 0023, y `forzar: true` no puede eludirlo; un duplicado termina en `23505`.
- **Referencias válidas.** Una cita, una orden de servicio o un consumo siempre apuntan a un vehículo, servicio o repuesto que existe; el error es `404` nombrando el registro, no un error genérico de foreign key.
- **Estados de cita.** Conjunto cerrado `PROGRAMADA` / `ATENDIDA` / `CANCELADA`, validado **tanto** en `POST /api/citas/{id}/estado` como en el `PATCH` genérico, así la máquina de estados no se puede saltear eligiendo otra ruta.
- **Cantidades y montos.** `cantidad` siempre es entero positivo; `mano_obra`, `tiempo_trabajo`, `stock_minimo`, `precio_compra` y `precio_venta` nunca son negativos.
- **Fechas reales.** `fecha` es `YYYY-MM-DD` y se valida contra el calendario (`2024-02-31` → `400`), no solo con un regex; `hora` es `HH:mm` de 24 h.
- **Stock derivado, nunca almacenado.** El stock se calcula como `SUM(ENTRADA) - SUM(SALIDA)`; no hay columna que una actualización perdida pueda corromper en silencio.
- **Stock nunca negativo.** Una SALIDA mayor que el saldo se rechaza con `409`; como el saldo se deriva del libro mayor y no se puede restar de otra forma, la regla se cumple por construcción.
- **Consumo y salida van juntos.** Registrar un consumo inserta la línea **y** el movimiento SALIDA de la misma cantidad. Si el movimiento falla, el consumo insertado se revierte a mano y se re-lanza el error original.
- **Precio histórico congelado.** `consumo.precio_unitario` captura el `precio_venta` del catálogo en el momento del consumo y el cliente nunca puede enviarlo. Cambiar el precio del repuesto no reescribe ningún total histórico.
- **Editar no reprecia.** En `PATCH /api/consumos/{id}`, cambiar solo la `cantidad` conserva el precio congelado; cambiar el `id_repuesto` re-deriva el precio del catálogo. El costo del servicio se calcula sobre esos precios congelados, con redondeo a 2 decimales.
- **Libro mayor append-only.** No hay `PATCH` ni `DELETE` de movimientos: un error se corrige con un movimiento compensatorio. Por eso `stock_bajo` se enciende con `stock_actual <= stock_minimo` (caer exactamente al mínimo ya requiere reposición).
- **Borrados con referencias vivas devuelven `409`**, no un error genérico: el detalle nombra el recurso y el id que bloquea el borrado.
- **Contratos estrictos.** Todos los esquemas Zod son `.strict()`: mandar `id`, `created_at` o una clave desconocida devuelve `400` con el detalle del campo, en vez de ignorar el valor en silencio. Los mensajes de validación están en español porque los ve el usuario final.
- **Una sola grilla de horarios.** La atención va de 09:00 a 18:00 en franjas de 60 minutos; ninguna cita se agenda fuera de ese rango ni pisando otra, y el choque responde `409 HORARIO_OCUPADO` nombrando cada cita en conflicto en lugar de un error genérico.
- **Bloquear un horario no cancela citas.** Un `horario_bloqueado` impide reservas **nuevas** en el rango y marca esas franjas como `bloqueada` en la disponibilidad, pero las citas ya creadas quedan intactas: decidir si se reprograman es una conversación con el cliente, no un efecto secundario de un `POST`.
- **La foto nunca entra en la base.** Solo se persiste `vehiculo.foto_url`; el binario vive en el bucket `vehiculos` de Storage, con tope de 5 MB y tipos restringidos a JPEG/PNG/WebP validados por el servidor.
- **Reseñas solo con trayectoria.** Un cliente necesita al menos 2 citas en estado `ATENDIDA` para comentar; el umbral es `403` (no `400`) porque la petición está bien formada, y `id_cliente` siempre sale del JWT. La lista pública proyecta sin `id_cliente`, así que los testimonios nunca revelan qué cuenta escribió qué.

### Limitaciones conocidas (documentadas a propósito)

- **Sin transacciones.** El esquema asumido no expone ninguna función Postgres, así que la línea de consumo y su movimiento no son atómicos. Dos consumos simultáneos del mismo repuesto pueden pasar ambos el control de stock. El orden de operaciones hace que el modo de falla sea "consumo presente, movimiento ausente" (stock sobrestimado, conservador) y no el peligroso inverso. El arreglo es una función SQL con `SELECT ... FOR UPDATE` llamada por `supabase.rpc`.
- **Editar o borrar un consumo no ajusta el libro mayor.** El SALIDA original queda como está, y una ENTRADA compensatoria dejaría un movimiento que ningún consumo justifica. Para corregir el stock, borrá la línea y registrala de nuevo, o registrá una ENTRADA manual.

## Formato de respuesta

Toda respuesta del API es una de estas dos formas. El contrato está en `domain/api.ts` y se produce exclusivamente en `infrastructure/helpers/utils/response.ts` y `infrastructure/core/errors/error-handler.ts`, así que no puede variar entre endpoints.

**Éxito**

```json
{
  "success": true,
  "data": { "id": 1, "nombre": "Maria Gonzalez" },
  "message": "Cliente obtenido"
}
```

| Status | Cuándo |
| --- | --- |
| `200 OK` | Lecturas y actualizaciones |
| `201 Created` | Recursos creados (`created()`) |
| `204 No Content` | Borrados, sin cuerpo — ni siquiera un envelope vacío |

**Error**

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "No hay stock suficiente del repuesto",
    "details": ["Stock disponible: 4.", "Cantidad solicitada: 10."]
  }
}
```

`code` es inglés, estable y apto para ramificar en el cliente. `message` y `details` están siempre en español, porque se muestran al usuario final.

| `code` | HTTP | Origen |
| --- | --- | --- |
| `BAD_REQUEST` | 400 | Petición malformada, id no numérico, JSON inválido, desajuste de `tipo` en entradas/salidas |
| `VALIDATION_ERROR` | 400 | Falla de esquema Zod (un `details` por issue) |
| `INVALID_FORMAT` | 400 | Código Postgres `22P02` (enum inválido, fecha malformada) |
| `UNAUTHORIZED` | 401 | Token ausente, malformado, expirado o rechazado |
| `FORBIDDEN` | 403 | Rol no permitido; también `42501` y `PGRST301` (RLS) |
| `NOT_FOUND` | 404 | Recurso inexistente; también `PGRST116` |
| `CONFLICT` | 409 | Choque con el estado actual: duplicado (`23505`), referencia en uso (`23503`), stock insuficiente |
| `HORARIO_OCUPADO` | 409 | La franja pedida choca con una cita activa; el detalle lista cada conflicto |
| `HORARIO_BLOQUEADO` | 409 | La franja pedida cae dentro de un `horario_bloqueado` |
| `INTERNAL_ERROR` | 500 | Fallo inesperado |

`HORARIO_OCUPADO` y `HORARIO_BLOQUEADO` son `409` con `code` propio para que el cliente pueda ramificar sin parsear el mensaje en español: las dos condiciones significan "elegí otra hora", pero el remedio es distinto (ver la disponibilidad vs. pedir un horario que el taller no cerró).

`DUPLICATE_RECORD`, `RELATION_ERROR` y `DATABASE_ERROR` existen en el catálogo (`infrastructure/core/errors/api-error.ts`) para ampliarlo, pero las rutas actuales mapean las condiciones equivalentes a `CONFLICT`.

Un fallo interno nunca filtra detalle: hints de PostgREST, stack traces y strings de conexión se loguean en el servidor y el cliente recibe un `500` opaco.

## Edge Functions

Procesos críticos en Deno bajo `database/functions/`. Hablan **el mismo contrato de respuesta** que la API REST, así que un cliente no puede deducir por la forma cuál transporte respondió. Detalle operativo en [`database/functions/README.md`](database/functions/README.md).

| Función | Método y ruta (relativa a `/functions/v1/`) | Acceso | Propósito |
| --- | --- | --- | --- |
| `generar-recibo` | `POST /generar-recibo` | Autenticado | Renderiza una orden como recibo en texto plano. Body: `{ id_servicio }` |
| `consultar-stock` | `GET /consultar-stock` | ADMIN, CLIENTE | Stock actual por repuesto con `stock_bajo`. Query: `?repuesto_id=` y/o `?nombre=` |
| `registrar-salida` | `POST /registrar-salida` | ADMIN | Agrega una SALIDA. Body: `{ id_repuesto, cantidad }` |
| `registrar-entrada` | `POST /registrar-entrada` | ADMIN | Agrega una ENTRADA. Body: `{ id_repuesto, cantidad, fecha? }` |
| `calcular-costo` | `GET /calcular-costo?id_servicio=N` | Autenticado | Mano de obra + materiales de una orden |

Todas responden `OPTIONS` (204) con el bloque CORS por su cuenta: Supabase no los agrega solo. **Ojo con el blindaje RLS (0005):** estas funciones usan la anon key + JWT del llamador, y tras el `REVOKE` de `anon` y el RLS sin políticas en las 7 tablas de negocio, cualquier consulta por PostgREST les devolvería **0 filas**. No tienen callers en frontend ni backend (auditoría): si algún día se habilitan, requieren políticas propias por rol (ver `0005_blindaje_rls.sql`).

**Local** (requiere Docker para el stack de Supabase):

```bash
supabase start              # levanta Supabase local
supabase functions serve    # sirve en http://127.0.0.1:54321/functions/v1/<nombre>

deno check database/functions/generar-recibo/index.ts   # verificar sin desplegar
```

**Deploy**:

```bash
supabase link --project-ref <project-ref>
supabase secrets set ALLOWED_ORIGIN=https://tu-frontend.com

supabase functions deploy generar-recibo     # o deploy sin nombre, para todas
```

`ALLOWED_ORIGIN` es el valor de `Access-Control-Allow-Origin`; en producción debe ser el origen real del frontend. Las funciones usan `verify_jwt = true` (default) **y** validan el JWT por su cuenta, porque el chequeo de rol vive en el código y no en la gateway. `SUPABASE_SERVICE_ROLE_KEY` no se usa en Edge Functions, a propósito.

## Postman

La colección está en [`openspec/api/collection.json`](openspec/api/collection.json) (formato Collection v2.1): **70 peticiones** en 13 carpetas numeradas, que cubren las 69 operaciones de la API más la variante `GET /api/vehiculos?id_cliente=N`.

**Importar**: Postman → *Import* → arrastrá `openspec/api/collection.json`, o `File > Import > File`.

**Usarla**:

1. Ajustá la variable de colección `base_url` (por defecto `http://localhost:3000`). `supabase_url` está para las Edge Functions.
2. Si vas a probar el alta de administradores, seteá `bootstrap_token` con el valor de `ADMIN_BOOTSTRAP_TOKEN`.
3. Ejecutá **01 Auth → Iniciar sesion**. El test script guarda el `access_token` en la variable de colección.
4. La autenticación está definida a **nivel de colección** (`bearer` con `{{access_token}}`), así que todas las peticiones la heredan. Cuatro la desactivan con `noauth` por ser rutas públicas: *Registrar cliente*, *Crear primer administrador*, *Iniciar sesion* y *Listar comentarios*.
5. Los test scripts de los `POST` guardan el id creado en `id_cliente`, `id_vehiculo`, `id_cita`, `id_servicio`, `id_repuesto`, `id_consumo`, `id_bloqueo` e `id_comentario`, de modo que el resto de las peticiones se encadena sin copy-paste de ids.

Variables disponibles: `base_url`, `supabase_url`, `access_token`, `admin_email`, `admin_password`, `bootstrap_token`, `query_paginacion` (`limit=10&offset=0`), `fecha_cita` (`2026-10-15`), `id_cliente`, `id_vehiculo`, `id_cita`, `id_servicio`, `id_repuesto`, `id_consumo`, `id_bloqueo`, `id_comentario`.

Notas de uso:

- `query_paginacion` viaja como un único parámetro de query sin valor (`?{{query_paginacion}}`), por eso Postman le agrega un `=` vacío al final: la URL real queda `?limit=10&offset=0=`. El parámetro vacío es ignorado por el servidor y no cambia el resultado.
- `fecha_cita` es una fecha **futura**: los horarios bloqueados rechazan fechas pasadas con `400`, así que una fecha vieja haría fallar *Crear horario bloqueado* aunque el resto de la colección ande. Cambiala si la ejecutás en el futuro respecto del default.
- En **Conteo de citas** el parámetro `estado` viene **deshabilitado** (trae el total general); habilitalo para pedir el desglose por estado.
- En **Listar citas** el parámetro `estado` viene habilitado con `PROGRAMADA`; deshabilitalo para listar todas.
- **Subir foto del vehiculo** usa `multipart/form-data` con el campo `foto` en modo *file*: dejalo vacío (o elegí una imagen) y **no** agregues un `Content-Type` a mano, porque Postman debe armar el `boundary` solo.
- **PDF de la cita** responde binario: en Postman no se ve renderizado, se guarda desde *Body → Save to a file* y se abre como archivo.
- Hay ejemplos guardados (`Examples`) para *Iniciar sesion*, *Listar clientes*, *Costo del servicio*, *Registrar consumo* (201 y 409 sin stock) y *Registrar salida* (201 y 409 sin stock).

## Estructura del proyecto

```
taller-adrian-mvc/
└── src/                              # raíz del proyecto Next.js (único hijo)
    ├── app/                          # Router de Next.js (equivalente técnico de routes/web.php)
    │   ├── api/                      # Adaptadores de ruta, 50 archivos route.ts congelados
    │   │   ├── _lib/                 # Helpers compartidos: NO es ruteable (prefijo _)
    │   │   │   ├── route-helpers.ts  # parseIdParam, parseBody, parseEnumQuery, toPaginatedData
    │   │   │   └── consumo-validation.ts # Esquemas de las líneas de consumo
    │   │   ├── auth/                 # register, bootstrap-admin, login, logout, me
    │   │   ├── clientes/             # lista, me, [id], [id]/historial
    │   │   ├── mis-vehiculos/        # autoservicio del CLIENTE, [id]
    │   │   ├── mis-citas/            # autoservicio del CLIENTE, [id]
    │   │   ├── vehiculos/            # lista (?id_cliente=), [id], [id]/foto, [id]/historial
    │   │   ├── citas/                # lista, conteo, disponibilidad, [id], [id]/estado, [id]/pdf
    │   │   ├── horarios-bloqueados/  # lista, [id] — los rangos que cierra el taller
    │   │   ├── comentarios/          # público y [id] (moderación)
    │   │   ├── servicios/            # lista, [id], [id]/costo, [id]/consumos
    │   │   ├── consumos/[id]/        # PATCH, DELETE
    │   │   ├── repuestos/            # lista, [id], [id]/movimientos
    │   │   └── inventario/           # catálogo, movimientos, stock/[id], entradas, salidas
    │   ├── fonts/                    # Fuentes usadas por layout.tsx
    │   └── globals.css, layout.tsx, page.module.css, favicon.ico, page.tsx
    ├── application/                  # Errores y lógica de aplicación compartida
    ├── config/                       # Config física: Wrangler API, OpenNext, ESLint, Vitest, env.ts
    ├── database/                     # migrations/, functions/, scripts/, seeders/
    ├── domain/                       # Contratos y tipos compartidos del dominio
    ├── infrastructure/               # Adaptadores y servicios técnicos compartidos
    ├── interfaces/                   # Fachadas HTTP compartidas
    ├── modules/                      # auth/, cita/, cliente/, comentario/, horario-bloqueado/, inventario/, servicio/, vehiculo/
    │   └── */application/use-cases/, */interfaces/http/controllers/
    ├── Views/                        # View Worker estático (HTML/CSS/JS/img/lib), 97 archivos rastreados
    ├── tests/                        # Unit/, Feature/, Views/
    ├── public/                       # logo.png usado por el PDF de recibo
    ├── storage/                      # caché incremental de TypeScript, logs y sesiones
    ├── openspec/                     # specs, diagramas, contrato API, decisiones y changelog
    ├── node_modules/                 # Árbol real de dependencias en la raíz (lo exige npm)
    ├── middleware.ts                 # Adaptador Next.js del middleware
    ├── wrangler.jsonc -> config\wrangler.api.jsonc  # Symlink relativo; config física en config/
    ├── open-next.config.ts           # Re-export de config/open-next.config.ts
    ├── config/assets.wrangler.jsonc  # Wrangler del worker estático (../Views)
    ├── .env.example                  # Plantilla (nunca contiene claves reales)
    └── .env                          # Claves reales, git-ignored
```

**Alias `@/`:** `tsconfig.json` resuelve las capas hacia `./<capa>/` y `@/app/api/*` hacia `./app/api/*`. No hay imports relativos `../` entre capas; por eso el movimiento no requirió editar lógica de negocio.

**La regla de las capas**: los adaptadores `route.ts` validan el borde (parseo de path, query y body) y no conocen reglas de negocio; los casos de uso son los únicos dueños de las reglas y validan de nuevo por dentro, para que un llamador interno no pueda saltear la validación entrando directo al caso de uso; los repositorios solo hacen queries y normalizan el sobre `{ data, error }` de supabase-js, y nunca lanzan `ApiError`. Todo error termina en `handleApiError`, que es el único lugar que decide el status HTTP.