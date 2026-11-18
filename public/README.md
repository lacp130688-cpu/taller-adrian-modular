# Public assets

**MVC layers are the top-level structure at `app/`; `src/` is only the Next.js framework adapter.** Public browser assets are served by the standalone `app/Views/` worker. The `app/public/` folder holds only Next.js static assets for this API.

| Diagram folder | Real location |
|----------------|---------------|
| `Views/` | `app/Views/` — the 56-file static View Worker, not React pages. Derived from the original frontend; 8 unreferenced assets removed, 4 buttons symmetrized, ids/labels/hooks unchanged; parity verified by tests and build.
| `src/` | `app/src/` — only `app/` (the router, technical equivalent of `routes/web.php`) and `middleware.ts`. |
| `public/` | `app/public/` — Next.js assets for the API worker. |

## Quick path

1. Add site images, CSS or JS to `app/Views/`.
2. Add assets needed by the API app to `app/public/`.
3. Keep the two sets separate; the Workers serve different roots.

## Details

| Location | Served by | Notes |
|----------|-----------|-------|
| `app/Views/` | `app/config/assets.wrangler.jsonc` static-assets worker | HTML, CSS, JS and images for the View. |
| `app/public/` | Next.js app / `app/config/wrangler.api.jsonc` (exposed as `app/wrangler.jsonc`) | Currently `logo.png`, used by receipt PDF generation. |
| `app/storage/` | Not served | Logical placeholders only; see `app/storage/README.md`. |

## Checklist

- [ ] No View asset was copied into `app/public/`.
- [ ] `app/public/logo.png` remains in place for `cargarLogoPng`.

## Next step

Read `app/openspec/diagrams/deployment.md` for the two-worker layout.
