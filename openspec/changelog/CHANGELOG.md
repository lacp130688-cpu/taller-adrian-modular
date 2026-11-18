# Changelog

## [Unreleased] - 2026-11-18

### Added

- MVC support folders under `app/`: `app/config/`, `app/public/`, `app/storage/`, `app/database/`, `app/tests/Unit/`, `app/tests/Feature/` and this `app/openspec/` tree.
- Endpoint map for the 50 controllers and adapters.
- Architecture, MVC-flow and deployment diagrams for the Next.js API plus static View worker.

### Changed

- Phase 1: moved 48 `backend/lib/` files byte-identically into `app/Models`, `app/Services`, `app/Core` and `app/Helpers`; extracted 50 real controllers; left `app/src/app/api/**/route.ts` as thin adapters.
- Phase 2: renamed the standalone View worker from `frontend/` to `Views/`; renamed `tests/frontend/` to `tests/Views/`; updated runtime paths, documentation paths and TypeScript alias documentation.
- Phase 3: moved the Next.js project root from `backend/` to the repository root; moved all layers into root `app/`; moved the real View worker into `app/src/Views/`; merged dependencies, `node_modules` and lockfile; split API tests into `tests/Unit/` and `tests/Feature/`.
- Phase 4: made `app/` the only child of `taller-adrian-mvc/` and the Next.js project root; moved the App Router to `app/src/app/` and every remaining root item into `app/`; replaced the two old links with a single `app/frontend` link (removed in Phase 6).
- Phase 5: deleted historical junk from this copy; folded `app/types/` into `app/src/Models/types/`, `app/deploy/wrangler.jsonc` into `app/config/assets.wrangler.jsonc`, the middleware adapter into `app/src/middleware.ts` and both Vitest configs into `app/config/`; documented stack-required files.
- Phase 6: removed the `app/frontend` link after updating protected test path strings to `Views`; moved Wrangler API, OpenNext and ESLint configs into `app/config/` with root adapters; renamed `.env.local` to `.env`, deleted the redundant `.env.local.example`, and merged root `ARCHITECTURE.md` into `app/openspec/diagrams/architecture.md`. This phase also trialled moving the physical npm tree to `app/vendor/node_modules/` behind a root junction; that part was reverted in Phase 7.
- Phase 7: reverted the npm-tree relocation. `app/node_modules/` is a real directory at the project root again and `app/vendor/node_modules/` was removed; `app/vendor/` keeps only `README.md` as the conceptual PHP-vendor note. The root junction made packages resolvable, but `next build` repeatedly emptied the relocated tree (493 → 0 entries) and broke the project; npm requires `node_modules/` at the project root. The root `wrangler.jsonc` is now a relative file symlink to `config\wrangler.api.jsonc` so it survives moving the folder.
- Phase 8: consolidated the application into a single `app/src/` tree. Moved all seven layers (`Controllers`, `Models`, `Services`, `Core`, `Helpers`, `Middleware`, `Views`) from `app/` into `app/src/` byte-identically; retargeted every `@/...` alias in `app/tsconfig.json` to `./src/...` (including `@/app/*` → `./src/*` and `@/app/api/*` → `./src/app/api/*`) so no business import changed. Deleted `app/routes/` after folding its 50-row endpoint map into `app/openspec/api/endpoints.md`, because the App Router already owns routing. Deleted `app/vendor/` because Composer's vendor concept does not apply to a pure Next.js/JS project; the real `app/node_modules/` tree was never moved or junctioned. Updated the static worker path in `app/config/assets.wrangler.jsonc` to `../src/Views` and only the path strings in 13 test files so the View worker still resolves; assertions and logic are unchanged.

- Phase 9: restored the MVC-first layout after rejecting the src-only consolidation. Moved all seven layers (`Controllers`, `Models`, `Views`, `Services`, `Core`, `Helpers`, `Middleware`) byte-identically from `app/src/` back to the root of `app/` with `Move-Item`; `src/` now contains exactly two entries, `app/` and `middleware.ts`. Retargeted all 29 non-router aliases in `app/tsconfig.json` from `./src/...` to `./...` while keeping `@/app/api/*` → `./src/app/api/*` for the router imports (49 import statements across 45 controller files). Changed `app/config/assets.wrangler.jsonc` to `"directory": "../Views"` (resolves to the worker, now 56 files), `app/config/eslintrc.json` to `app/Views/**`, and only the path strings in the 13 affected test files. Updated all layout docs to lead with the decision that MVC layers are the top-level structure at `app/` and `src/` is only the Next.js framework adapter; `src/app` is the router (the technical equivalent of `routes/web.php`) and `Views/` is the static View Worker derived from the original frontend (now 56 files; 8 unreferenced assets removed, 4 buttons symmetrized, ids/labels/hooks unchanged; parity verified by tests and build), not React pages. `node_modules`, `distDir`, the root `tsconfig.json`, the `wrangler.jsonc` symlink and the three-line `open-next.config.ts` were untouched.

- Phase 10: Clarified diagram-to-stack name mapping in docs; no structure or code changed.
- Phase 11: Removed 9 unreferenced files (1 TS cache + 8 unused View assets) and normalized 4 button paddings for symmetry; no functional/JS/route change; Views now 56 files; parity re-verified by full tests and build.

### Verified

- `tsc --noEmit`, backend Vitest, `npm run build`, OpenNext build and View-worker Vitest were run from `app/` after the changes.
- Final state after Phase 9: `tsc` 0 errors, two consecutive `npm run build` runs exit 0 with `node_modules` stable at 493 entries, OpenNext build 0, 50 `/api` routes in the manifest, View tests `4 failed | 5 passed` files and `15 failed | 53 passed` tests, API tests `7 failed | 46 passed` files and `28 failed | 661 passed` tests. These match the pre-consolidation baselines exactly.
- The 56 files in `app/Views/` are derived from the original frontend; 8 unreferenced assets were removed and 4 auth/hero/citas buttons were given symmetric padding; all functionality, ids, labels and JS hooks are unchanged. Functional parity verified by full test suite and build. Original and backup sample hashes are unchanged (5 files each).
- Original `taller-adrian/` and `respaldo/taller-adrian/` were only read, never written.
- A pure `tsconfig.json` stub and a relocated `distDir` were tested and reverted: Next.js needs a full root `tsconfig.json` (`userTsConfig.include.push`), and OpenNext needs the default `.next/server/middleware-manifest.json`.

### Not changed

- Business logic, validation rules, UI strings, migrations and Supabase functions/scripts (untouched in every copy). The one-off `_fix_*` patch scripts and seed SQL files were deleted from this copy only.
- Test assertions and logic: only path strings in 13 test files were retargeted from `src/Views/` back to `Views/` after the worker moved to the root of `app/`.
- `src/lib/supabase/` and `src/lib/validations/` were not created as physical folders. The existing `@/lib/supabase/*`, `@/lib/validations/*` and sibling aliases already resolve to `Core/`, `Helpers/` and `Services/` at the root of `app/`, so a split would add cosmetic churn without changing behavior.
