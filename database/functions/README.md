# Supabase Edge Functions

Funciones de procesos críticos del backend de Taller Adrián en Supabase Edge Functions. Hablan el **mismo contrato de respuesta** que la API REST en `app/api/**`, de modo que un cliente no puede distinguir por la forma de la respuesta qué transporte respondió.

| Contrato | Forma |
| --- | --- |
| Éxito | `{ "success": true, "data": ..., "message": "..." }` |
| Error | `{ "success": false, "error": { "code": "...", "message": "...", "details": [] } }` |

`code` está en inglés y es legible por máquina. `message` y `details` están siempre en español, porque se muestran al usuario final.

---

## Requisitos

- **Deno 2.1+** — las Edge Functions son proyectos Deno, no Node. `deno --version`.
- **Supabase CLI** — se instala con `npm install -g supabase` (o `npx supabase <command>` si prefiere no instalarla globalmente).
- La CLI incluye su propio Deno, así que una instalación local de Deno solo hace falta para `deno check` / `deno lint` fuera de `supabase functions serve`.

Verifique ambos:

```bash
deno --version
supabase --version
```

## Desarrollo local

```bash
# desde la raíz del proyecto
supabase start          # inicia la pila local de Supabase (requiere Docker)
supabase functions serve
```

`supabase functions serve` vigila esta carpeta y recarga automáticamente al guardar. Cada función se sirve en:

```
http://127.0.0.1:54321/functions/v1/<nombre>
```

Comprobación de tipos sin desplegar:

```bash
deno check supabase/functions/generar-recibo/index.ts
```

## Despliegue

```bash
supabase link --project-ref <your-project-ref>

# Obligatorio en todos los entornos: Edge Runtime los inyecta por defecto.
supabase secrets set ALLOWED_ORIGIN=https://tu-frontend.com

supabase functions deploy generar-recibo
supabase functions deploy consultar-stock
supabase functions deploy registrar-salida
supabase functions deploy registrar-entrada
supabase functions deploy calcular-costo

# o todos a la vez
supabase functions deploy
```

Establezca `verify_jwt = true` (el valor predeterminado) para que la plataforma rechace las llamadas no autenticadas antes de que lleguen al código de la función. Las funciones **también** validan el JWT por su cuenta, porque la comprobación del rol ocurre aquí y no en la pasarela.

## Variables de entorno

| Variable | Requerida | Valor predeterminado | Propósito |
| --- | --- | --- | --- |
| `SUPABASE_URL` | sí | — | La inyecta el entorno de ejecución. También se lee desde `supabase/functions/.env` en local. |
| `SUPABASE_ANON_KEY` | sí | — | La inyecta el entorno de ejecución. Es la clave **anon**, no `service_role`: RLS debe seguir activo. |
| `ALLOWED_ORIGIN` | no | `*` | Valor de `Access-Control-Allow-Origin`. En producción, establézcalo al origen del frontend. |

Para el desarrollo local, cree `supabase/functions/.env` (ignorado por git):

```
ALLOWED_ORIGIN=http://localhost:3000
```

`SUPABASE_URL` y `SUPABASE_ANON_KEY` ya los proporciona `supabase functions serve`: no los codifique de forma rígida.

> `SUPABASE_SERVICE_ROLE_KEY` **nunca** se usa aquí, de forma deliberada. Estas funciones se autentican con el JWT propio de quien llama más la clave anon, de modo que cada consulta sigue pasando por Row Level Security exactamente igual que en la API de Next.

---

## Funciones

| Función | Método y ruta | Acceso | Propósito |
| --- | --- | --- | --- |
| `generar-recibo` | `POST /generar-recibo` | cualquier usuario autenticado | Renderiza una orden de servicio como recibo en texto plano. Cuerpo: `{ id_servicio }`. |
| `consultar-stock` | `GET /consultar-stock` | ADMIN, CLIENTE | Stock actual por repuesto, con el indicador `stock_bajo`. Parámetros: `?repuesto_id=` y/o `?nombre=`. |
| `registrar-salida` | `POST /registrar-salida` | **ADMIN** | Añade una SALIDA. Cuerpo: `{ id_repuesto, cantidad }`. |
| `registrar-entrada` | `POST /registrar-entrada` | **ADMIN** | Añade una ENTRADA. Cuerpo: `{ id_repuesto, cantidad, fecha? }`. |
| `calcular-costo` | `GET /calcular-costo?id_servicio=N` | cualquier usuario autenticado | Mano de obra + materiales de una orden de servicio. |

Cada función responde `OPTIONS` por su cuenta (`204`) con el bloque CORS: Supabase no añade esas cabeceras automáticamente.

### Ejemplos

```bash
TOKEN=<access-token>

curl -s -X POST "$SUPABASE_URL/functions/v1/generar-recibo" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"id_servicio": 42}'

curl -s "$SUPABASE_URL/functions/v1/consultar-stock?nombre=filtro" \
  -H "Authorization: Bearer $TOKEN"

curl -s -X POST "$SUPABASE_URL/functions/v1/registrar-salida" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"id_repuesto": 7, "cantidad": 2}'
```

---

## Estructura

```
supabase/functions/
├── deno.json                 # Deno config: compilerOptions + import map
├── _shared/                  # NO es una función: App Router / CLI lo omite
│   ├── cors.ts               # CORS headers + preflight
│   ├── response.ts           # ok() / created() / error() / parseJsonBody()
│   ├── auth.ts               # getUser() / requireAuth() / requireAdmin()
│   └── db.ts                 # createDbClient() + row types
├── generar-recibo/index.ts
├── consultar-stock/index.ts
├── registrar-salida/index.ts
├── registrar-entrada/index.ts
└── calcular-costo/index.ts
```

Las importaciones dentro de `supabase/functions/**` deben usar **extensiones `.ts` explícitas** (`../_shared/auth.ts`). El alias `@/` es una asignación de rutas de `tsconfig.json` de Next.js y Deno no puede resolverlo: Deno lee en su lugar el mapa `imports` de `deno.json`.

---

## Roles

`app_metadata.role` se lee **primero** porque lo escribe el servidor y el usuario final no puede editarlo. `user_metadata.role` es el valor de respaldo, para proyectos que inicializan los roles allí. El valor se recorta y se convierte a mayúsculas, de modo que `admin` y `ADMIN` son equivalentes.

Una declaración no reconocida o ausente se resuelve como **`CLIENTE`**, nunca como `ADMIN`. `getUser()` rechaza con `401` antes de consultar cualquier rol, de modo que un token inválido no puede llegar a una decisión de autorización.

- `401` — sin token, esquema incorrecto o token rechazado/vencido. Los tres casos responden de forma idéntica a propósito, para que el endpoint no sirva para distinguir "sin token" de "token inválido".
- `403` — token válido, rol no permitido (las escrituras requieren `ADMIN`).

---

## Limitación conocida: `registrar-salida` no es transaccional

El saldo se lee y el movimiento se escribe **sin ningún bloqueo intermedio**, porque el esquema asumido no expone ninguna función de Postgres que haga ambas cosas de forma atómica: `Functions` en `lib/supabase/types.ts` es `[_ in never]: never` y no existe el directorio `supabase/migrations/`. Por lo tanto, dos SALIDAs concurrentes pueden superar ambas la comprobación y, juntas, dejar el stock real en negativo.

Es el mismo compromiso que asume `InventarioService.registrarSalida` en la API de Next, y está documentado en la cabecera de la función.

**Para corregirlo adecuadamente:**

1. Cree `ejecutar_salida(p_repuesto integer, p_cantidad integer)` en Postgres: bloquee las filas del libro mayor del repuesto (`SELECT ... FOR UPDATE`), vuelva a calcular el saldo dentro de la transacción, lance `RAISE` cuando la cantidad lo supere y luego inserte.
2. Regenere los tipos: `npx supabase gen types typescript --project-id <ref> --schema public`
3. Reemplace el bloque marcado como `NON-TRANSACTIONAL FALLBACK` en `registrar-salida/index.ts` por `supabase.rpc("ejecutar_salida", ...)`.

Hasta que se completen los tres pasos, la comprobación del saldo es una salvaguarda de mejor esfuerzo, no una garantía. Las reglas 18-19 (stock nunca negativo) se cumplen para cualquier petición individual; solo corren riesgo bajo concurrencia.

---

## Relacionado

Las Edge Functions leen las mismas tablas que la API REST mediante las mismas políticas de RLS. Si el catálogo cambia, reconcilie **ambas** definiciones de tipos: el espejo mantenido a mano en `_shared/db.ts` y el generado `lib/supabase/types.ts`.
