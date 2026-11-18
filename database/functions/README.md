# Supabase Edge Functions

Critical-process functions for the Taller Adrian backend. They speak the **same
response contract** as the Next.js REST API in `app/src/app/api/**`, so a client cannot
tell from the response shape which transport answered.

| Contract | Shape |
| --- | --- |
| Success | `{ "success": true, "data": ..., "message": "..." }` |
| Failure | `{ "success": false, "error": { "code": "...", "message": "...", "details": [] } }` |

`code` is English and machine-readable. `message` and `details` are always
Spanish, because they are shown to the end user.

---

## Requirements

- **Deno 2.1+** — Edge Functions are Deno projects, not Node ones. `deno --version`.
- **Supabase CLI** — installed with `npm install -g supabase` (or
  `npx supabase <command>` if you prefer not to install it globally).
- The CLI bundles its own Deno, so a local Deno install is only needed for
  `deno check` / `deno lint` outside `supabase functions serve`.

Verify both:

```bash
deno --version
supabase --version
```

## Local development

```bash
# from the project root (app/)
supabase start          # boots the local Supabase stack (needs Docker)
supabase functions serve
```

`supabase functions serve` watches this folder and hot-reloads on save. Each
function is served at:

```
http://127.0.0.1:54321/functions/v1/<nombre>
```

Type-check without deploying:

```bash
deno check supabase/functions/generar-recibo/index.ts
```

## Deploy

```bash
supabase link --project-ref <your-project-ref>

# Required in every environment - the Edge Runtime injects these by default.
supabase secrets set ALLOWED_ORIGIN=https://tu-frontend.com

supabase functions deploy generar-recibo
supabase functions deploy consultar-stock
supabase functions deploy registrar-salida
supabase functions deploy registrar-entrada
supabase functions deploy calcular-costo

# or all at once
supabase functions deploy
```

Set `verify_jwt = true` (the default) so the platform rejects unauthenticated
calls before they ever reach the function code. The functions **also** validate
the JWT themselves, because the role check happens here and not at the gateway.

## Environment variables

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `SUPABASE_URL` | yes | — | Injected by the runtime. Also read from `supabase/functions/.env` locally. |
| `SUPABASE_ANON_KEY` | yes | — | Injected by the runtime. The **anon** key, not `service_role`: RLS must stay in force. |
| `ALLOWED_ORIGIN` | no | `*` | Value of `Access-Control-Allow-Origin`. Set it to the frontend origin in production. |

For local development create `supabase/functions/.env` (git-ignored):

```
ALLOWED_ORIGIN=http://localhost:3000
```

`SUPABASE_URL` and `SUPABASE_ANON_KEY` are already provided by
`supabase functions serve` — do not hardcode them.

> `SUPABASE_SERVICE_ROLE_KEY` is **never** used here on purpose. These functions
> authenticate with the caller's own JWT plus the anon key, so every query still
> goes through Row Level Security exactly as it does in the Next API.

---

## Functions

| Function | Method & route | Access | Purpose |
| --- | --- | --- | --- |
| `generar-recibo` | `POST /generar-recibo` | any authenticated | Renders a service order as a plain-text receipt. Body: `{ id_servicio }`. |
| `consultar-stock` | `GET /consultar-stock` | ADMIN, CLIENTE | Current stock per part, with the `stock_bajo` flag. Query: `?repuesto_id=` and/or `?nombre=`. |
| `registrar-salida` | `POST /registrar-salida` | **ADMIN** | Appends a SALIDA. Body: `{ id_repuesto, cantidad }`. |
| `registrar-entrada` | `POST /registrar-entrada` | **ADMIN** | Appends an ENTRADA. Body: `{ id_repuesto, cantidad, fecha? }`. |
| `calcular-costo` | `GET /calcular-costo?id_servicio=N` | any authenticated | Labor + materials of a service order. |

Every function answers `OPTIONS` itself (`204`) with the CORS block — Supabase
does not add those headers for you.

### Examples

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

## Layout

```
supabase/functions/
├── deno.json                 # Deno config: compilerOptions + import map
├── _shared/                  # NOT a function - the App Router / CLI skips it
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

Imports inside `supabase/functions/**` must use **explicit `.ts` extensions**
(`../_shared/auth.ts`). The `@/` alias is a Next.js `tsconfig.json` path mapping
and Deno cannot resolve it — Deno reads the `imports` map in `deno.json` instead.

---

## Roles

`app_metadata.role` is read **first** because it is written server side and the
end user cannot edit it. `user_metadata.role` is the fallback, for projects that
bootstrap roles there. The value is trimmed and upper-cased, so `admin` and
`ADMIN` are equivalent.

An unrecognised or missing claim resolves to **`CLIENTE`**, never to `ADMIN`.
`getUser()` rejects with `401` before a role is ever consulted, so an invalid
token cannot reach an authorization decision.

- `401` — no token, wrong scheme, or token rejected/expired. The three cases
  answer identically on purpose, so the endpoint cannot be used to tell "no
  token" from "bad token".
- `403` — valid token, role not allowed (writes require `ADMIN`).

---

## Known limitation: `registrar-salida` is not transactional

The balance is read and the movement is written with **no lock in between**,
because the assumed schema exposes no Postgres function to do both atomically —
`Functions` in `lib/supabase/types.ts` is `[_ in never]: never`, and there is no
`supabase/migrations/` directory. Two concurrent SALIDAs can therefore both pass
the check and together drive real stock negative.

This is the same trade-off `InventarioService.registrarSalida` makes in the
Next API, and it is documented in the function header.

**To fix it properly:**

1. Create `ejecutar_salida(p_repuesto integer, p_cantidad integer)` in Postgres:
   lock the part's ledger rows (`SELECT ... FOR UPDATE`), recompute the balance
   inside the transaction, `RAISE` when the quantity exceeds it, then insert.
2. Regenerate the types: `npx supabase gen types typescript --project-id <ref> --schema public`
3. Replace the block marked `NON-TRANSACTIONAL FALLBACK` in
   `registrar-salida/index.ts` with `supabase.rpc("ejecutar_salida", ...)`.

Until all three are done the balance check is a best-effort guard, not a
guarantee. Rules 18-19 (stock never negative) hold for any single request; they
are only at risk under concurrency.

---

## Related

The Edge Functions read the same tables as the REST API through the same RLS
policies. If the catalogue changes, reconcile **both** type definitions: the
hand-maintained mirror in `_shared/db.ts` and the generated
`lib/supabase/types.ts`.