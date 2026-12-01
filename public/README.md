# Assets públicos

Los assets públicos del navegador los sirve el worker independiente `Views/`. La carpeta `public/` contiene solo los assets estáticos que necesita la API Next.js/OpenNext. La arquitectura vigente está descrita en `../ARCHITECTURE.md`.

| Carpeta del diagrama | Ubicación real |
|----------------|---------------|
| `Views/` | `Views/` — frontend estático servido por Cloudflare Assets Worker. |
| Raíz del proyecto | `app/`, `modules/`, `domain/`, `application/`, `infrastructure/`, `interfaces/`, `config/` | Estructura modular vigente. |
| `public/` | `public/` — assets estáticos de la API Next.js. |

## Ruta rápida

1. Añada imágenes, CSS o JS del sitio a `Views/`.
2. Añada a `public/` los assets que necesita la app de la API.
3. Mantenga ambos conjuntos separados; los Workers sirven raíces distintas.

## Detalles

| Ubicación | Servido por | Notas |
|----------|-----------|-------|
| `Views/` | worker de assets estáticos `config/assets.wrangler.jsonc` | HTML, CSS, JS e imágenes del View. |
| `public/` | app de Next.js / `config/wrangler.api.jsonc` (expuesto como `wrangler.jsonc`) | Actualmente `logo.png`, usado en la generación del PDF de recibos. |
| `storage/` | No se sirve | Marcadores lógicos y caché incremental de TypeScript; consulte `storage/README.md`. |

## Lista de comprobación

- [ ] No se copió ningún asset del View a `public/`.
- [ ] `public/logo.png` sigue en su lugar para `cargarLogoPng`.

## Paso siguiente

Consulte `openspec/diagrams/deployment.md` para el diseño de dos Workers.
