# Architecture diagram

**MVC layers are the top-level structure at `app/`; `src/` is only the Next.js framework adapter.** `taller-adrian-mvc/` contains exactly one child, `app/`, which is the Next.js project root. The seven MVC layers sit at the root of `app/`. `src/` contains exactly two entries: `app/` (the Next.js router) and `middleware.ts` (the middleware adapter). One static View worker, one OpenNext API worker, and Supabase behind the Models layer.

## Diagram folder map

| Diagram folder | Real location |
|----------------|---------------|
| `Controllers/` | `app/Controllers/` — 50 real handlers, one per API path. |
| `Models/` | `app/Models/` — repositories; domain types in `app/Models/types/`. |
| `Services/` | `app/Services/` — application services. |
| `Core/` | `app/Core/` — cross-cutting infrastructure. |
| `Helpers/` | `app/Helpers/` — pure helpers and schemas. |
| `Middleware/` | `app/Middleware/` — CORS and fixed-window rate limit. |
| `Views/` | `app/Views/` — the 56-file static View Worker, **not** React pages. Derived from the original frontend; 8 unreferenced assets removed and 4 auth/hero/citas buttons given symmetric padding; all functionality, ids, labels and JS hooks unchanged. Functional parity verified by full test suite and build.
| `routes/` | `app/src/app/api/**/route.ts` — the Next.js router, the technical equivalent of `routes/web.php` in Laravel; thin re-exports only. |
| `src/` | `app/src/` — only `app/` and `middleware.ts`. |
| `config/`, `database/`, `public/`, `storage/`, `tests/`, `openspec/` | Root of `app/`, unchanged. |

The owner's Phase 9 decision keeps the real stack names below; the diagram names are conceptual only and are not files to create.

| Diagram name | Real name | Reason |
|--------------|-----------|--------|
| `wrangler.toml` | `app/wrangler.jsonc` (relative symlink to `config/wrangler.api.jsonc`) | Wrangler 4 + OpenNext 1.15 discover JSONC here and the worker main is `.open-next/worker.js`; a `.toml` rename would break discovery. |
| `next.config.ts` | `app/next.config.mjs` | Next.js 14.2.35 loads the ESM config; this project does not compile a TypeScript next config, so a `.ts` rename would break the build. |
| layers under `src/` | layers at the root of `app/`; `src/` is only the adapter | Phase 9 decision: MVC layers are the visible top-level structure; `src/app` is the technical equivalent of `routes/web.php` (its `route.ts` files are one-line re-exports of real controllers) and `src/middleware.ts` is the framework adapter. `Views/` stays the 56-file static View Worker, derived from the original frontend; 8 unreferenced assets removed, 4 buttons symmetrized, ids/labels/hooks unchanged; parity verified by tests and build; not React pages. |

This does not claim zero framework files. npm, Next.js, Wrangler, Vitest and OpenNext impose fixed names and locations; they are listed below with reasons.

## Quick path

1. The View worker serves HTML/CSS/JS from `app/Views/`.
2. The API worker receives `/api/*` calls and runs CORS plus rate limiting in `app/Middleware/middleware.ts` through the required `app/src/middleware.ts` adapter.
3. Each `app/src/app/api/**/route.ts` file only re-exports handlers from `app/Controllers/`.
4. Controllers own request handling; Services own orchestration; Models own data access; Core and Helpers supply cross-cutting code.

## Details

```mermaid
flowchart LR
  Browser -->|HTML/CSS/JS| ViewWorker["Views Worker<br/>app/config/assets.wrangler.jsonc"]
  Browser -->|fetch /api/*| ApiWorker["API Worker<br/>app/wrangler.jsonc symlink"]
  ApiWorker --> Config["Physical config<br/>app/config/wrangler.api.jsonc"]

  subgraph ApiWorker
    MW["Middleware<br/>app/Middleware + app/src/middleware.ts"]
    AD["Route adapters<br/>app/src/app/api/**/route.ts"]
    C["Controllers<br/>app/Controllers/"]
    S["Services<br/>app/Services/"]
    M["Models<br/>app/Models/"]
    K["Core + Helpers<br/>app/Core, app/Helpers"]
    MW --> AD --> C --> S --> M
    K -.-> C
    K -.-> S
    K -.-> M
  end

  M --> Supabase["Supabase<br/>Postgres + Auth + Storage"]
```

### Layer map

| Area | Location | Role |
|------|----------|------|
| Controllers | `app/Controllers/*.controller.ts` | The 50 real handlers: request parsing, auth checks and responses. One flat file per API path. |
| Routes | `app/src/app/api/**/route.ts` | 50 thin adapters. Next.js derives URLs from these paths; no business logic here. |
| Models | `app/Models/` | Repositories and shared repository helpers; database access only. Domain types live in `app/Models/types/`. |
| Services | `app/Services/` | Application services; orchestrate repositories and validations. |
| Core | `app/Core/` | `auth/`, `config/`, `errors/`, `supabase/` and `rate-limit.ts`. Cross-cutting infrastructure. |
| Helpers | `app/Helpers/` | `validations/`, `utils/` and `pdf/`. Pure helpers and schemas. |
| Middleware | `app/Middleware/middleware.ts` | CORS headers and fixed-window rate limiting. `app/src/middleware.ts` is the required thin adapter. |
| Views | `app/Views/` | The real static worker: HTML, CSS, JS, images, `lib/`, manifests and `_headers`. 56 files, derived from the original frontend; 8 unreferenced assets removed, 4 buttons symmetrized, ids/labels/hooks unchanged; parity verified by tests and build. Not React pages. |
| Config | `app/config/`, `app/next.config.mjs`, `app/tsconfig.json` | Physical config files that resolve by explicit path, plus the two root framework files that Next.js must see. |
| Public | `app/public/` | Static asset served by the Next.js app (`logo.png` for receipt PDFs). |
| Storage | `app/storage/` | Structural placeholders for logs, cache and sessions; the TypeScript incremental cache also lives in `storage/cache/`. |
| Database | `app/database/`, `app/Models/` | Migrations, Edge Functions, scripts and typed repository access. |
| Tests | `app/tests/Unit/`, `app/tests/Feature/`, `app/tests/Views/` | Vitest suites, selected with configs in `app/config/`. |
| Dependencies | `app/node_modules/` | The single physical npm tree: a real directory at the project root (493 entries). No `vendor/` folder exists. |
| OpenSpec | `app/openspec/` | Specs, diagrams, API contract, database overview, decisions and changelog. |

### Compatibility links

These entries are toolchain adapters, not MVC layers. They exist because a CLI or framework resolves a fixed name from the project root.

| Entry | Target | Reason |
|-------|--------|--------|
| `app/wrangler.jsonc` (relative file symlink) | `config\wrangler.api.jsonc` | Wrangler discovers `wrangler.jsonc` from the current directory; the relative target keeps the link valid when the folder is moved. |
| `app/open-next.config.ts` (3-line adapter) | `./config/open-next.config` | The OpenNext CLI resolves that filename from the project root; the implementation stays in `config/`. |
| `app/src/middleware.ts` (adapter) | `app/Middleware/middleware.ts` | Next.js only detects middleware at the project root or beside `src/app/`. |

`app/node_modules/` is not an adapter: it is the real npm dependency directory required at the project root. A previous layout moved the tree to `app/vendor/node_modules/` and used a root junction to resolve packages. `next build` repeatedly emptied that tree (493 → 0 entries) and broke the project, so the move was reverted and `app/vendor/` was later deleted entirely: `app/node_modules/` remains a real directory at the project root.

There is no `frontend` link or directory. Protected tests read `../../../Views/...` directly; only path strings changed when the View worker moved back to the root of `app/`, and assertions and test logic are unchanged.

### Constraints

- npm resolves packages from `app/node_modules/`, so the tree must stay at the project root. Relocating it under `vendor/` with a root junction was reverted because `next build` emptied it (493 → 0 entries); `vendor/` was then deleted.
- Next.js App Router owns `app/src/app/api/**/route.ts`; moving those files would change public URLs, so only their contents are re-exports.
- `app/tsconfig.json` remains a full config at the project root. A pure `extends` stub failed with `Cannot read properties of undefined (reading 'push')` in `next/dist/lib/typescript/writeConfigurationDefaults.js`, because Next.js reads and mutates `include` during build.
- `tsconfig.tsbuildinfo` is redirected to `app/storage/cache/tsconfig.tsbuildinfo`; no compiler cache remains at the project root.
- `next.config.mjs` keeps `distDir` at the default `.next`. Moving it to `storage/cache/.next` made OpenNext fail with `ENOENT ... app\.next\server\middleware-manifest.json`.
- `.open-next/` stays at the project root because `@opennextjs/aws/dist/build/helper.js` hardcodes `path.join(buildOutputPath, ".open-next")`; Wrangler consumes `.open-next/worker.js` and `.open-next/assets`.
- Legacy `@/lib/...` imports still resolve through explicit aliases in `app/tsconfig.json`, so moved files kept their original import text and behavior.
- The seven domain type files live in `app/Models/types/`; `@/types/*` and `@/types` point there.
- The API is built with `npm run build` (OpenNext) and `opennextjs-cloudflare build`, then deployed with the API Worker config. The View is deployed separately with `app/config/assets.wrangler.jsonc`; its `"directory": "../Views"` resolves to `app/Views/`.

### Toolchain-required files (not MVC layers)

These entries keep their names and location because npm or the framework resolves them there.

| Entry | Why it stays |
|-------|--------------|
| `package.json`, `package-lock.json` | npm manifest and lockfile: scripts, dependency set and reproducible installs. |
| `node_modules/` | Real directory at `app/`; npm requires the dependency tree at the project root. The `vendor/` relocation was reverted. |
| `tsconfig.json` | TypeScript compiler options and the `@/` aliases; must be a full config at the project root. |
| `next-env.d.ts` | Generated by Next.js to declare framework ambient types. |
| `next.config.mjs` | Next.js reads this file from the project root at dev/build time. |
| `src/app/` | Next.js App Router; folder names here define the public `/api` URLs. |
| `src/middleware.ts` | Next.js only detects middleware at the project root or beside `src/app/`. |
| `.next/` | Default Next.js build output; OpenNext reads its manifests from this fixed path. |
| `.open-next/` | OpenNext hardcodes the output directory name at the project root; Wrangler reads the worker and assets from here. |
| `open-next.config.ts` | Three-line root adapter re-exporting `./config/open-next.config` for the CLI. |
| `wrangler.jsonc` | Relative file symlink to `config\wrangler.api.jsonc`, required by Wrangler discovery from the project root. |
| `config/eslintrc.json` | ESLint config; `npm run lint` passes `--config config/eslintrc.json`. |
| `.gitignore` | Ignore rules discovered from the project root; ignores real env files and allows only `.env.example`. |
| `.env`, `.env.example` | Local secrets and the versioned template. Both are loaded from the project root. |
| `config/vitest.view.config.mjs`, `config/vitest.backend.config.mjs` | Vitest is given an explicit `--config` path; `include` globs resolve from `app/`. |
| `config/` | Explicit `--config` paths and Wrangler/OpenNext discovery; supports the root adapters. |

### Generated build artifacts

`npm run build` generates `app/.next/`; TypeScript writes `app/storage/cache/tsconfig.tsbuildinfo`; the OpenNext build generates `app/.open-next/`. These are gitignored and intentionally left in place so the worker can be inspected and verified without rebuilding.

## Checklist

- [ ] `taller-adrian-mvc/` contains exactly one child: `app/`.
- [ ] All seven MVC layers exist at the root of `app/`: `Controllers/` 50, `Models/` 18, `Services/` 10, `Core/` 10, `Helpers/` 17, `Middleware/` 1 and `Views/` 56.
- [ ] `src/` contains exactly two entries: `app/` and `middleware.ts`.
- [ ] `app/src/app/api` contains 50 `route.ts` adapters.
- [ ] `app/Views/` contains the 56-file real View worker, derived from the original frontend; 8 unreferenced assets removed, 4 buttons symmetrized, ids/labels/hooks unchanged; parity verified by tests and build.
- [ ] `app/node_modules/` is a real directory at the project root (493 entries) and `app/vendor/` does not exist.
- [ ] No `routes/` or `vendor/` folder exists at the root of `app/`.
- [ ] No `frontend` link or `frontend/` path string remains; protected tests read `../../../Views/...` directly.
- [ ] `app/wrangler.jsonc` is a relative file symlink to `config\wrangler.api.jsonc`.
- [ ] `tsc --noEmit`, both Vitest baselines, `npm run build` and the OpenNext build were run after the restructure.

## Next step

See [mvc-flow.md](mvc-flow.md) for the per-request sequence and [deployment.md](deployment.md) for the two Workers.
