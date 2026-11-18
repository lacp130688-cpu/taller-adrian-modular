# Storage placeholders

**MVC layers are the top-level structure at `app/`; `src/` is only the Next.js framework adapter.** Cloudflare Workers have no writable filesystem, so `logs/`, `cache/` and `sessions/` are logical placeholders, not runtime storage. Actual file persistence is handled by Supabase Storage through `app/Models/storage.repository.ts`.

| Diagram folder | Real location |
|----------------|---------------|
| `Models/` | `app/Models/` — repository access to Supabase Storage. |
| `routes/` | `app/src/app/api/**/route.ts` — the Next.js router, the technical equivalent of `routes/web.php`. |
| `Views/` | `app/Views/` — 56-file static View Worker, not React pages. Derived from the original frontend; 8 unreferenced assets removed, 4 buttons symmetrized, ids/labels/hooks unchanged; parity verified by tests and build.
| `storage/` | `app/storage/` — this folder, unchanged. |

## Quick path

1. Use Supabase Storage for uploaded binaries.
2. Keep these directories only as structure markers.
3. Do not write runtime data to them.

## Details

| Path | Status | Purpose in this layout |
|------|--------|------------------------|
| `app/storage/logs/.gitkeep` | Placeholder | Reserved for a future log convention; no worker writes here. |
| `app/storage/cache/.gitkeep` | Placeholder | Reserved for a future cache convention; no worker writes here. |
| `app/storage/sessions/.gitkeep` | Placeholder | JWTs are sent in the `Authorization` header; no server sessions are stored here. |

## Checklist

- [ ] Each subdirectory contains only `.gitkeep`.
- [ ] No secrets or runtime files are placed here.

## Next step

See `app/database/README.md` for persisted data and `app/openspec/diagrams/deployment.md` for Worker constraints.
