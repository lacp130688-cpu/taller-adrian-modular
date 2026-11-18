# Functional requirements

**MVC layers are the top-level structure at `app/`; `src/` is only the Next.js framework adapter.** These requirements are derived from endpoints and services that already exist. No new feature is introduced by this restructure.

| Diagram folder | Real location |
|----------------|---------------|
| `Controllers/`, `Services/`, `Models/`, `Core/`, `Helpers/`, `Middleware/`, `Views/` | `app/<layer>/` (`Views/` is the 56-file static View Worker, derived from the original frontend; 8 unreferenced assets removed, 4 buttons symmetrized, ids/labels/hooks unchanged; parity verified by tests and build; not React pages) |
| `routes/` | `app/src/app/api/**/route.ts` — the Next.js router, the technical equivalent of `routes/web.php` |
| `src/` | `app/src/` — only `app/` and `middleware.ts` |

## Quick path

1. Trace each requirement to its controller or service evidence.
2. Use `app/openspec/api/endpoints.md` for the public paths.
3. Use `app/openspec/specs/README.md` for behavior notes.

## Details

| ID | Requirement | Evidence |
|----|-------------|----------|
| FR-01 | Register, authenticate and sign out users with role-aware access. | `api-auth-*`, Core auth helpers. |
| FR-02 | Manage customers and their vehicles, including self-service `/api/mis-*`. | `api-clientes*`, `api-vehiculos*`, `api-mis-vehiculos*`. |
| FR-03 | Create, list, update and confirm appointments; expose free slots by date. | `api-citas*`, `api-mis-citas*`, `CitaService`. |
| FR-04 | Manage service orders, consumptions, costs, closing, reopening and receipt PDFs. | `api-servicios*`, `api-consumos/[id]`, `ServicioService`, `ReciboPdfService`. |
| FR-05 | Manage spare parts, inventory entries, exits and movements; derive stock from the ledger. | `api-repuestos*`, `api-inventario*`, `InventarioService`. |
| FR-06 | Publish customer comments and manage them as an admin. | `api-comentarios*`, `ComentarioService`. |
| FR-07 | Block agenda hours and manage supply reminders. | `api-horarios-bloqueados*`, `HorarioBloqueadoService`. |
| FR-08 | Return a consistent success and error envelope for every API response. | `app/Helpers/utils/response.ts`, `app/Core/errors/error-handler.ts`. |
| FR-09 | Apply CORS headers and a fixed-window rate limit before API dispatch. | `app/Middleware/middleware.ts`, `app/Core/rate-limit.ts`. |

## Checklist

- [ ] Every requirement maps to existing code.
- [ ] No requirement depends on the legacy `frontend/`, `backend/` or repository-root `Views/` directory names.

## Next step

See `app/openspec/changelog/CHANGELOG.md` for the restructure entry.
