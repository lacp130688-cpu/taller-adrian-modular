# Database overview

**MVC layers are the top-level structure at `app/`; `src/` is only the Next.js framework adapter.** The schema is defined by SQL migrations under `app/database/migrations/`. This page summarizes entities by repository name only and does not restate column definitions.

| Diagram folder | Real location |
|----------------|---------------|
| `Models/` | `app/Models/` — repositories and typed domain contracts. |
| `routes/` | `app/src/app/api/**/route.ts` — the Next.js router, the technical equivalent of `routes/web.php`. |
| `Views/` | `app/Views/` — 56-file static View Worker, not React pages; derived from the original frontend; 8 unreferenced assets removed, 4 buttons symmetrized, ids/labels/hooks unchanged; parity verified by tests and build.
| `src/` | `app/src/` — only `app/` and `middleware.ts`. |

## Quick path

1. Open a migration for exact DDL.
2. Open the matching repository under `app/Models/` for data access.
3. Use `README.md` for the existing table reference.

## Details

| Repository | Entity area |
|------------|-------------|
| `cita.repository.ts` | Appointments and their states. |
| `cliente.repository.ts` | Customers and account linkage. |
| `comentario.repository.ts` | Customer notices and ratings. |
| `horario-bloqueado.repository.ts` | Blocked agenda slots. |
| `inventario.repository.ts` | Inventory movements. |
| `repuesto.repository.ts` | Spare parts and supplies catalog. |
| `servicio.repository.ts` | Service orders. |
| `storage.repository.ts` | Supabase Storage assets and public URL helpers. |
| `vehiculo.repository.ts` | Vehicles. |

Shared query helpers live in `shared.ts`; barrel exports live in `index.ts`. Seed SQL files remain at the project root `app/` and were not moved.

## Checklist

- [ ] No migration or seed SQL was edited.
- [ ] Row types remain in `app/Core/supabase/types.ts`.

## Next step

See `app/database/README.md` for file locations and the `seeders/` placeholder.
