# Deployment diagram

**MVC layers are the top-level structure at `app/`; `src/` is only the Next.js framework adapter.** Deployment uses two Cloudflare Workers with different roots. Names below come from the checked-in Wrangler files. Paths are relative to `taller-adrian-mvc/`; the API project root is `app/`.

| Diagram folder | Real location |
|----------------|---------------|
| `Views/` | `app/Views/` — the 56-file static View Worker, not React pages. Derived from the original frontend; 8 unreferenced assets removed and 4 auth/hero/citas buttons given symmetric padding; all functionality, ids, labels and JS hooks unchanged. Functional parity verified by full test suite and build.
| `routes/` | `app/src/app/api/**/route.ts` — the Next.js router, the technical equivalent of `routes/web.php`. |
| MVC layers | `app/Controllers/`, `app/Models/`, `app/Services/`, `app/Core/`, `app/Helpers/`, `app/Middleware/`. |
| `src/` | `app/src/` — only `app/` and `middleware.ts`. |

Framework files are not omitted: npm, Next.js and Wrangler still require fixed names at the project root.

## Quick path

1. Build the View worker from `app/Views/` with `app/config/assets.wrangler.jsonc`.
2. Build the API worker from `app/` with `npm run build` then `npx opennextjs-cloudflare build`.
3. Deploy the API worker with `app/wrangler.jsonc`, a relative file symlink to `config\wrangler.api.jsonc`.

## Details

```mermaid
flowchart TB
  subgraph ViewWorker["Worker: taller-adrian"]
    Assets["assets.directory: ../Views<br/>single-page-application fallback"]
  end

  subgraph ApiWorker["Worker: taller-adrian-api"]
    Next["OpenNext worker.js<br/>compatibility_flags: nodejs_compat, global_fetch_strictly_public"]
    ApiAssets["assets.directory: .open-next/assets<br/>binding: ASSETS"]
    KV["RATE_LIMIT_KV binding"]
    Next --> ApiAssets
    Next --> KV
  end

  ViewWorker -->|fetch /api/*| ApiWorker
```

| Worker | Config | Root |
|--------|--------|------|
| `taller-adrian` | `app/config/assets.wrangler.jsonc` | Static assets in `app/Views/`. |
| `taller-adrian-api` | `app/wrangler.jsonc` (relative symlink) → `config\wrangler.api.jsonc` | OpenNext bundle in `app/.open-next/`. |

## Checklist

- [ ] The root `wrangler.jsonc` link target is relative (`config\wrangler.api.jsonc`), so the folder can be moved.
- [ ] `app/config/assets.wrangler.jsonc` resolves `../Views` to the 56-file static worker in `app/Views/`, derived from the original frontend; 8 unreferenced assets removed, 4 buttons symmetrized, ids/labels/hooks unchanged; parity verified by tests and build.
- [ ] No deploy was executed as part of this restructure.
- [ ] `RATE_LIMIT_KV` is configured only in the API worker.

## Next step

See `app/config/README.md` for why config files stay at the project root.
