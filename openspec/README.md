# OpenSpec index

**MVC layers are the top-level structure at `app/`; `src/` is only the Next.js framework adapter.** This tree documents the current Taller Adrian system: a Next.js 14 API on Cloudflare Workers, Supabase persistence and a standalone static View worker. It contains no PHP assumptions and no invented features. Paths inside this tree are relative to `taller-adrian-mvc/`; the API project root is `app/`, the MVC layers sit at its root, and `src/` holds only `app/` (the router) and `middleware.ts` (the adapter). The former `app/routes/` docs were folded into `api/endpoints.md`, and `app/vendor/` was deleted; toolchain files with fixed names remain at `app/`.

| Diagram folder | Real location |
|----------------|---------------|
| `Controllers/`, `Models/`, `Services/`, `Core/`, `Helpers/`, `Middleware/` | `app/<layer>/` |
| `Views/` | `app/Views/` — 56-file static View Worker, not React pages; derived from the original frontend; 8 unreferenced assets removed, 4 buttons symmetrized, ids/labels/hooks unchanged; parity verified by tests and build.
| `routes/` | `app/src/app/api/**/route.ts` — Next.js router, the technical equivalent of `routes/web.php` |
| `src/` | `app/src/` — only `app/` and `middleware.ts` |

Framework files are not omitted or denied: see `diagrams/architecture.md` for the full list.

## Quick path

1. Start with [diagrams/architecture.md](diagrams/architecture.md) for the layer map.
2. Follow [diagrams/mvc-flow.md](diagrams/mvc-flow.md) for a request.
3. Use [api/endpoints.md](api/endpoints.md) and [database/schema.md](database/schema.md) for contracts.
4. Read [decisions/001-use-mvc.md](decisions/001-use-mvc.md) for the layout rationale.

## Details

| Path | Contents |
|------|----------|
| `diagrams/` | Architecture, request flow and deployment diagrams. |
| `specs/` | Feature notes derived from existing code. |
| `api/` | Endpoint groups and response envelope. |
| `database/` | Entity overview pointing to migrations. |
| `decisions/` | Architecture decision records. |
| `requirements/` | Functional requirements derived from existing features. |
| `changelog/` | Restructure history. |

## Checklist

- [ ] Every statement is traceable to code, config or migrations in this repository.
- [ ] No secrets appear in this tree.

## Next step

Open `app/openspec/specs/README.md` for the implemented feature list.
