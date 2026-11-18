# MVC request flow

**MVC layers are the top-level structure at `app/`; `src/` is only the Next.js framework adapter.** Every `/api/*` call passes through the thin route adapter before reaching the controller that holds the original handler code.

| Diagram folder | Real location |
|----------------|---------------|
| `Views/` | `app/Views/` — the 56-file static View Worker, not React pages. Derived from the original frontend; 8 unreferenced assets removed and 4 auth/hero/citas buttons given symmetric padding; all functionality, ids, labels and JS hooks unchanged. Functional parity verified by full test suite and build.
| `Middleware/` | `app/Middleware/middleware.ts`, reached through the `app/src/middleware.ts` adapter. |
| `routes/` | `app/src/app/api/**/route.ts` — the Next.js router, the technical equivalent of `routes/web.php`. |
| `Controllers/`, `Services/`, `Models/`, `Core/`, `Helpers/` | `app/<layer>/`. |

## Quick path

1. `app/Views/` sends `fetch` with `Authorization: Bearer <JWT>` and `Content-Type: application/json`.
2. `app/src/middleware.ts` re-exports the CORS and rate-limit middleware from `app/Middleware/middleware.ts`.
3. The adapter re-exports the controller's `GET`, `POST`, `PATCH` or `DELETE`.
4. The response envelope is produced by the shared helpers.

## Details

```mermaid
sequenceDiagram
  participant V as Views worker
  participant MW as Middleware
  participant R as route.ts adapter
  participant C as Controller
  participant S as Service
  participant M as Model repository
  participant DB as Supabase

  V->>MW: /api/* (Authorization JWT)
  MW->>MW: CORS headers, fixed-window rate limit
  MW->>R: Next.js dispatch
  R->>C: re-exported handler
  C->>S: validated input
  S->>M: repository call
  M->>DB: PostgREST / Auth / Storage
  DB-->>M: rows or error
  M-->>S: typed data
  S-->>C: domain result
  C-->>R: success or error response
  R-->>V: JSON envelope
```

## Checklist

- [ ] Auth checks remain in controllers and Core helpers.
- [ ] Response shapes are unchanged from phase 1.

## Next step

Open `app/Controllers/api-citas.controller.ts` as a representative controller.
