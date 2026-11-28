# Assets públicos

**`src/` es la raíz del proyecto y usa un monolito modular por capas según ADR 002 (`openspec/decisions/002-modular-monolith.md`).** Los assets públicos del navegador los sirve el worker independiente `Views/`. La carpeta `public/` contiene solo los assets estáticos de Next.js para esta API.

| Carpeta del diagrama | Ubicación real |
|----------------|---------------|
| `Views/` | `Views/` — el View Worker estático de 97 archivos rastreados, no páginas React. Derivado del frontend original; 8 assets sin referencias eliminados, 4 botones simetrizados, ids/etiquetas/hooks sin cambios; paridad verificada por pruebas y build. |
| `src/` | raíz del repositorio: `app/` (enrutador, equivalente técnico de `routes/web.php`), `domain/`, `application/`, `infrastructure/`, `interfaces/`, `modules/` y `middleware.ts`. |
| `public/` | `public/` — assets de Next.js para el worker de la API. |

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
