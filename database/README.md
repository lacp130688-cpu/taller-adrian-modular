# Database

**MVC layers are the top-level structure at `app/`; `src/` is only the Next.js framework adapter.** The schema source of truth remains `app/database/migrations/`. This folder documents where schema sources live and keeps an empty `seeders/` placeholder; the one-off seed SQL files previously at the `app/` root were removed from this copy.

| Diagram folder | Real location |
|----------------|---------------|
| `Models/` | `app/Models/` — repository access and row types. |
| `routes/` | `app/src/app/api/**/route.ts` — the Next.js router, the technical equivalent of `routes/web.php`. |
| `Views/` | `app/Views/` — 56-file static View Worker, not React pages. Derived from the original frontend; 8 unreferenced assets removed, 4 buttons symmetrized, ids/labels/hooks unchanged; parity verified by tests and build.
| `database/` | `app/database/` — this folder, unchanged. |

## Quick path

1. Read `app/database/migrations/` for schema changes.
2. Use `app/database/scripts/` for provisioning work; no one-off seed SQL remains in this copy.
3. Do not move migration, function or script files.

## Details

| Item | Location | Rule |
|------|----------|------|
| Migrations | `app/database/migrations/` | Not modified by this restructure. |
| Edge functions | `app/database/functions/` | Not modified by this restructure. |
| Supabase scripts | `app/database/scripts/` | Not modified by this restructure. |
| Repository access | `app/Models/` | PostgREST through `supabase-js`. |
| `app/database/seeders/` | This folder | Structural placeholder with `.gitkeep` only. |

## Checklist

- [ ] No migration, function or script file was moved; one-off seed SQL was deleted from this copy only.
- [ ] Row types remain in `app/Core/supabase/types.ts`.

## Next step

Read `app/openspec/database/schema.md` for the entity overview derived from repository names.
