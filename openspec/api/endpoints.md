# API contract summary

**MVC layers are the top-level structure at `app/`; `src/` is only the Next.js framework adapter.** Fifty endpoints are grouped below by resource. Every path is backed by a thin `route.ts` adapter under `app/src/app/api/**` and a controller under `app/Controllers/`. The endpoint-to-controller map at the end replaces the removed `app/routes/` folder.

| Diagram folder | Real location |
|----------------|---------------|
| `Controllers/` | `app/Controllers/` — 50 real handlers. |
| `routes/` | `app/src/app/api/**/route.ts` — the Next.js router, the technical equivalent of `routes/web.php`. |
| `Views/` | `app/Views/` — 56-file static View Worker, not React pages; derived from the original frontend; 8 unreferenced assets removed, 4 buttons symmetrized, ids/labels/hooks unchanged; parity verified by tests and build.
| `src/` | `app/src/` — only `app/` and `middleware.ts`. |

## Quick path

1. Find the resource group and its method set.
2. Use the endpoint-to-controller map to locate the real handler.
3. Expect the shared response envelope described below.

## Details

| Group | Endpoints | Methods in the group |
|-------|-----------|----------------------|
| auth | 6 | POST login, register, logout, forgot-password, bootstrap-admin; GET me. |
| citas | 8 | Collection GET/POST; item GET/PATCH/DELETE; confirmar, estado, pdf, alertas, conteo, disponibilidad. |
| clientes | 4 | Collection GET/POST; item GET/PATCH/DELETE; me GET/PATCH. |
| comentarios | 2 | Collection GET/POST; item DELETE. |
| consumos | 1 | Item PATCH/DELETE. |
| horarios-bloqueados | 4 | Collection GET/POST; item GET/PATCH/DELETE; conflictos GET; abastecimiento GET/POST. |
| inventario | 5 | Collection GET; entradas POST; salidas POST; movimientos GET; stock item GET. |
| mis-citas | 3 | Collection GET/POST; item GET/PATCH/DELETE; confirmar POST. |
| mis-vehiculos | 3 | Collection GET/POST; item GET/PATCH/DELETE; historial GET. |
| repuestos | 3 | Collection GET/POST; item GET/PATCH/DELETE; movimientos GET. |
| servicios | 7 | Collection GET/POST; item GET/PATCH/DELETE; concluir, reabrir, recibo, costo; consumos GET/POST. |
| vehiculos | 4 | Collection GET/POST; item GET/PATCH/DELETE; foto POST/DELETE; historial GET. |

Response envelopes, from `README.md`:

| Outcome | Shape |
|---------|-------|
| Success | `{ success, data, message }` |
| Error | `{ success, error: { code, message, details } }` |

Authentication uses a JWT in the `Authorization` header. `app/src/middleware.ts` re-exports the CORS and fixed-window rate-limit middleware from `app/Middleware/middleware.ts`, which runs before dispatch.

## Endpoint-to-controller map

Derived from the current `app/src/app/api/**/route.ts` exports. `[id]` is a Next.js dynamic segment. There are 50 adapters and 50 controllers.

| Controller | Endpoint | Methods |
|---|---|---|
| `app/Controllers/api-auth-bootstrap-admin.controller.ts` | `/api/auth/bootstrap-admin` | POST |
| `app/Controllers/api-auth-forgot-password.controller.ts` | `/api/auth/forgot-password` | POST |
| `app/Controllers/api-auth-login.controller.ts` | `/api/auth/login` | POST |
| `app/Controllers/api-auth-logout.controller.ts` | `/api/auth/logout` | POST |
| `app/Controllers/api-auth-me.controller.ts` | `/api/auth/me` | GET |
| `app/Controllers/api-auth-register.controller.ts` | `/api/auth/register` | POST |
| `app/Controllers/api-citas-id-confirmar.controller.ts` | `/api/citas/[id]/confirmar` | POST |
| `app/Controllers/api-citas-id-estado.controller.ts` | `/api/citas/[id]/estado` | POST |
| `app/Controllers/api-citas-id-pdf.controller.ts` | `/api/citas/[id]/pdf` | GET |
| `app/Controllers/api-citas-id.controller.ts` | `/api/citas/[id]` | GET, PATCH, DELETE |
| `app/Controllers/api-citas-alertas.controller.ts` | `/api/citas/alertas` | GET |
| `app/Controllers/api-citas-conteo.controller.ts` | `/api/citas/conteo` | GET |
| `app/Controllers/api-citas-disponibilidad.controller.ts` | `/api/citas/disponibilidad` | GET |
| `app/Controllers/api-citas.controller.ts` | `/api/citas` | GET, POST |
| `app/Controllers/api-clientes-id-historial.controller.ts` | `/api/clientes/[id]/historial` | GET |
| `app/Controllers/api-clientes-id.controller.ts` | `/api/clientes/[id]` | GET, PATCH, DELETE |
| `app/Controllers/api-clientes-me.controller.ts` | `/api/clientes/me` | GET, PATCH |
| `app/Controllers/api-clientes.controller.ts` | `/api/clientes` | GET, POST |
| `app/Controllers/api-comentarios-id.controller.ts` | `/api/comentarios/[id]` | DELETE |
| `app/Controllers/api-comentarios.controller.ts` | `/api/comentarios` | GET, POST |
| `app/Controllers/api-consumos-id.controller.ts` | `/api/consumos/[id]` | PATCH, DELETE |
| `app/Controllers/api-horarios-bloqueados-id.controller.ts` | `/api/horarios-bloqueados/[id]` | GET, PATCH, DELETE |
| `app/Controllers/api-horarios-bloqueados-abastecimiento.controller.ts` | `/api/horarios-bloqueados/abastecimiento` | GET, POST |
| `app/Controllers/api-horarios-bloqueados-conflictos.controller.ts` | `/api/horarios-bloqueados/conflictos` | GET |
| `app/Controllers/api-horarios-bloqueados.controller.ts` | `/api/horarios-bloqueados` | GET, POST |
| `app/Controllers/api-inventario-entradas.controller.ts` | `/api/inventario/entradas` | POST |
| `app/Controllers/api-inventario-movimientos.controller.ts` | `/api/inventario/movimientos` | GET |
| `app/Controllers/api-inventario.controller.ts` | `/api/inventario` | GET |
| `app/Controllers/api-inventario-salidas.controller.ts` | `/api/inventario/salidas` | POST |
| `app/Controllers/api-inventario-stock-id.controller.ts` | `/api/inventario/stock/[id]` | GET |
| `app/Controllers/api-mis-citas-id-confirmar.controller.ts` | `/api/mis-citas/[id]/confirmar` | POST |
| `app/Controllers/api-mis-citas-id.controller.ts` | `/api/mis-citas/[id]` | GET, PATCH, DELETE |
| `app/Controllers/api-mis-citas.controller.ts` | `/api/mis-citas` | GET, POST |
| `app/Controllers/api-mis-vehiculos-id-historial.controller.ts` | `/api/mis-vehiculos/[id]/historial` | GET |
| `app/Controllers/api-mis-vehiculos-id.controller.ts` | `/api/mis-vehiculos/[id]` | GET, PATCH, DELETE |
| `app/Controllers/api-mis-vehiculos.controller.ts` | `/api/mis-vehiculos` | GET, POST |
| `app/Controllers/api-repuestos-id-movimientos.controller.ts` | `/api/repuestos/[id]/movimientos` | GET |
| `app/Controllers/api-repuestos-id.controller.ts` | `/api/repuestos/[id]` | GET, PATCH, DELETE |
| `app/Controllers/api-repuestos.controller.ts` | `/api/repuestos` | GET, POST |
| `app/Controllers/api-servicios-id-concluir.controller.ts` | `/api/servicios/[id]/concluir` | POST |
| `app/Controllers/api-servicios-id-consumos.controller.ts` | `/api/servicios/[id]/consumos` | GET, POST |
| `app/Controllers/api-servicios-id-costo.controller.ts` | `/api/servicios/[id]/costo` | GET |
| `app/Controllers/api-servicios-id-reabrir.controller.ts` | `/api/servicios/[id]/reabrir` | POST |
| `app/Controllers/api-servicios-id-recibo.controller.ts` | `/api/servicios/[id]/recibo` | GET |
| `app/Controllers/api-servicios-id.controller.ts` | `/api/servicios/[id]` | GET, PATCH, DELETE |
| `app/Controllers/api-servicios.controller.ts` | `/api/servicios` | GET, POST |
| `app/Controllers/api-vehiculos-id-foto.controller.ts` | `/api/vehiculos/[id]/foto` | POST, DELETE |
| `app/Controllers/api-vehiculos-id-historial.controller.ts` | `/api/vehiculos/[id]/historial` | GET |
| `app/Controllers/api-vehiculos-id.controller.ts` | `/api/vehiculos/[id]` | GET, PATCH, DELETE |
| `app/Controllers/api-vehiculos.controller.ts` | `/api/vehiculos` | GET, POST |

## Checklist

- [ ] Group counts add up to 50 endpoints.
- [ ] The endpoint-to-controller map has 50 rows and no duplicate controller name.
- [ ] No credentials or tokens are documented here.

## Next step

Read `app/openspec/specs/README.md` for the behavior behind these endpoints.
