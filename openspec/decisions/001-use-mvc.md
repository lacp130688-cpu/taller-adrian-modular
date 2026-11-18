# ADR 001: Use MVC layers with Next.js route adapters

**Status:** Accepted.

**Decision restated: MVC layers are the top-level structure at `app/`; `src/` is only the Next.js framework adapter.**

| Diagram folder | Real location |
|----------------|---------------|
| `Controllers/`, `Models/`, `Services/`, `Core/`, `Helpers/`, `Middleware/` | `app/<layer>/` |
| `Views/` | `app/Views/` — 56-file static View Worker, not React pages; derived from the original frontend; 8 unreferenced assets removed, 4 buttons symmetrized, ids/labels/hooks unchanged; parity verified by tests and build.
| `routes/` | `app/src/app/api/**/route.ts` — Next.js router, the technical equivalent of `routes/web.php` |
| `src/` | `app/src/` — only `app/` and `middleware.ts` |

Framework files remain where the toolchain resolves them; no "zero framework files" claim is made.

## Quick path

1. Keep controllers as the real request/response code.
2. Keep `route.ts` files at their Next.js paths as thin re-exports.
3. Keep the original system and its backup untouched.

## Details

| Topic | Decision |
|-------|----------|
| Context | The working Next.js 14 API had 50 route handlers, 48 `lib/` files and a separate static View worker. The owner asked for a professional MVC layout. |
| Decision | Move infrastructure into `Controllers`, `Models`, `Services`, `Core`, `Helpers`, `Middleware` and `Views`; leave `app/src/app/api/**/route.ts` as adapters. |
| Why controllers are real code | HTTP request parsing, auth checks and response construction already lived in route handlers. Copying them byte-for-byte preserves behavior. |
| Why adapters must remain | Next.js App Router derives public URLs from the physical `app/src/app/api/**/route.ts` paths. Moving a handler to `app/Controllers/` changes its URL; leaving a `route.ts` that re-exports keeps the URL and the export set intact. |
| Why the original is untouched | The owner required a separate restructured copy. All work happened under `taller-adrian-mvc`; `taller-adrian` and `respaldo/taller-adrian` were only read for verification. |
| Consequence | Legacy `@/lib/...` imports still resolve through explicit TypeScript aliases, so no import text had to change. |
| Rejected alternative | Physically moving route handlers into `Controllers/` and deleting `app/src/app/api/**` would break all 50 URLs. |

## Checklist

- [ ] 50 controllers and 50 adapters verified.
- [ ] Original and backup verified byte-identical after both phases; the derived `app/Views/` (56 files) is not byte-identical (8 unreferenced assets removed, 4 buttons symmetrized; ids, labels and JS hooks unchanged; parity verified by tests and build).

## Next step

Read `app/openspec/diagrams/architecture.md` for the current layer map and toolchain adapters. All seven layers live at the root of `app/`; `app/` remains the Next.js project root for toolchain files, and `src/` contains only the `app/` router and the `middleware.ts` adapter. The former `routes/` documentation folder was folded into `app/openspec/api/endpoints.md`, and `vendor/` was deleted because Composer concepts do not apply to this Next.js/JS project.
