# Diagrama de despliegue

El sistema se despliega en dos Cloudflare Workers independientes: uno para la API y otro para el frontend estático.

## Despliegue

```mermaid
flowchart TB
  Browser["Navegador"]

  subgraph AssetsWorker["Worker: taller-adrian-modular"]
    Static["Assets estáticos\nconfig/assets.wrangler.jsonc\nDirectorio: Views/"]
  end

  subgraph ApiWorker["Worker: taller-adrian-modular-api"]
    Next["Next.js / OpenNext\nconfig/wrangler.api.jsonc\nmain: .open-next/worker.js"]
    KV["Binding: RATE_LIMIT_KV"]
    Env["Vars/Secrets:\nSUPABASE_URL, SUPABASE_ANON_KEY,\nSUPABASE_SERVICE_ROLE_KEY (secret)"]
    Next --> KV
    Next --> Env
  end

  Supabase["Supabase\nPostgres + Auth + Storage"]

  Browser -->|HTML/CSS/JS| Static
  Browser -->|fetch /api/*| Next
  Next --> Supabase
```

## Configuración

| Worker | Configuración | Raíz/despliegue |
|---|---|---|
| `taller-adrian-modular` | `config/assets.wrangler.jsonc` | Sirve `Views/` como assets estáticos. |
| `taller-adrian-modular-api` | `config/wrangler.api.jsonc` | API Next.js compilada por OpenNext (`.open-next/`). |

## Entornos

| Entorno | API | Assets | Config |
|---|---|---|---|
| Local | `http://localhost:3000` | servidor estático local (`Views/`) | `.env`, `Views/js/config.js` |
| Despliegue modular | `https://taller-adrian-modular-api.lacp130688.workers.dev` | `https://taller-adrian-modular.lacp130688.workers.dev` | `config/wrangler.api.jsonc`, `config/assets.wrangler.jsonc` |
| Staging (config) | según `staging.api.wrangler.jsonc` | según `staging.view.wrangler.jsonc` | `config/staging.*.wrangler.jsonc` |

## Notas

- `wrangler.jsonc` en la raíz del proyecto es un symlink relativo a `config/wrangler.api.jsonc`.
- No se despliega como parte de cambios de documentación.
- Los secretos se configuran con Wrangler (`wrangler secret put ...`) y nunca se versionan.