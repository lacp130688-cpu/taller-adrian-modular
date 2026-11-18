# Configuration policy

**Decision: MVC layers are the top-level structure at `app/`; `src/` is only the Next.js framework adapter.** Configuration lives in `app/config/`, with fixed-name toolchain files at the project root `app/` because npm, Next.js, Wrangler and the OpenNext CLI resolve them from the current directory. `taller-adrian-mvc/` still contains only `app/`. `src/` now holds exactly two entries: `app/` (the router) and `middleware.ts` (the adapter). The former `app/routes/` and `app/vendor/` folders were removed.

| Diagram folder | Real location |
|----------------|---------------|
| `Controllers/`, `Models/`, `Services/`, `Core/`, `Helpers/`, `Middleware/` | `app/<layer>/` |
| `Views/` | `app/Views/` — 56-file static View Worker, not React pages. 
| `routes/` | `app/src/app/api/**/route.ts` — Next.js router, the technical equivalent of `routes/web.php` |
| `src/` | `app/src/` — only `app/` and `middleware.ts` |

This does not claim zero framework files: npm, Next.js, Wrangler, Vitest and OpenNext impose fixed names and locations.

## Quick path

1. Run every command from `taller-adrian-mvc/app/`.
2. Change Next.js or TypeScript settings in `app/next.config.mjs` or `app/tsconfig.json`.
3. Change API Worker settings in `app/config/wrangler.api.jsonc`; the root `wrangler.jsonc` is only the discovery name.
4. Change the OpenNext target in `app/config/open-next.config.ts`; the root file is a three-line re-export.
5. Change test discovery in `app/config/vitest.backend.config.mjs` or `app/config/vitest.view.config.mjs`.

## Details

| File | Location | Purpose |
|------|----------|---------|
| `next.config.mjs` | `app/` (project root) | Next.js 14 settings, including the limited CPU count used for builds. |
| `tsconfig.json` | `app/` (project root) | Full compiler config and `@/` compatibility aliases. `tsBuildInfoFile` points to `storage/cache/`. |
| `wrangler.api.jsonc` | `app/config/` (this folder) | API Worker name, `RATE_LIMIT_KV`, `nodejs_compat` and OpenNext assets. |
| `wrangler.jsonc` | `app/` (relative file symlink) | Relative link to `config\wrangler.api.jsonc`; discovers the API config from the project root and survives moving the folder. |
| `open-next.config.ts` | `app/config/` (this folder) | Cloudflare target used by the OpenNext build. |
| `open-next.config.ts` | `app/` (adapter) | Three-line re-export of the config above for the CLI. |
| `eslintrc.json` | `app/config/` (this folder) | ESLint rules; `npm run lint` passes `--config config/eslintrc.json`. |
| `assets.wrangler.jsonc` | `app/config/` (this folder) | Static View Worker; `"directory": "../Views"` resolves to `app/Views/`. |
| `vitest.backend.config.mjs` | `app/config/` (this folder) | API suite discovery under `tests/Unit/` and `tests/Feature/`. |
| `vitest.view.config.mjs` | `app/config/` (this folder) | View-worker suite discovery under `tests/Views/`. |
| `.env` / `.env.example` | `app/` (project root) | Real local secrets and the versioned template. `.env.local` and `.env.local.example` were removed. |

### Diagram mapping

The OpenSpec diagrams use conceptual config names. This stack maps them to the files above:

| Diagram reference | Existing counterpart |
|-------------------|----------------------|
| `config/app.ts` | `app/next.config.mjs` and `app/config/open-next.config.ts` |
| `config/database.ts` | `app/.env.example` plus `app/database/README.md` |
| `config/routes.ts` | `app/openspec/api/endpoints.md` plus `app/src/middleware.ts` |
| `wrangler.toml` | `app/wrangler.jsonc` (relative symlink to `config/wrangler.api.jsonc`) - Wrangler 4 + OpenNext 1.15 discover JSONC here and the worker main is `.open-next/worker.js`; a `.toml` rename would break discovery. |
| `next.config.ts` | `app/next.config.mjs` - Next.js 14.2.35 loads the ESM config; this project does not compile a TypeScript next config, so a `.ts` rename would break the build. |

## Verification

Run these from `taller-adrian-mvc/app/`:

```bash
.\node_modules\.bin\tsc.cmd --noEmit
npm test
npm run test:api
npm run build
.\node_modules\.bin\opennextjs-cloudflare.cmd build
```

## Checklist

- [ ] Root config adapters still resolve to files in this folder.
- [ ] `app/wrangler.jsonc` is a relative file symlink targeting `config\wrangler.api.jsonc`, not an absolute path.
- [ ] `app/node_modules/` is a real directory at the project root (493 entries); `app/vendor/` does not exist.
- [ ] There is no `frontend` link; protected tests read `../../../Views/...` directly.
- [ ] Path aliases in `app/tsconfig.json` resolve the layers at the root of `app/`; only `@/app/api/*` points to `./src/app/api/*`, beside the 56-file static View worker in `app/Views/` (derived from the original frontend; 8 unreferenced assets removed and 4 buttons symmetrized; ids, labels and JS hooks unchanged).
- [ ] `.env` is present locally and ignored; only `.env.example` is tracked as a template.

## Next step

See `app/openspec/diagrams/architecture.md` for the layer map and `app/openspec/diagrams/deployment.md` for the two Workers.
