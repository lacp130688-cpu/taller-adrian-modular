# Assets públicos

**Las capas MVC son la estructura de primer nivel en `app/`; `src/` es solo el adaptador del framework Next.js.** Los assets públicos del navegador los sirve el worker independiente `app/Views/`. La carpeta `app/public/` contiene solo los assets estáticos de Next.js para esta API.

| Carpeta del diagrama | Ubicación real |
|----------------|---------------|
| `Views/` | `app/Views/` — el View Worker estático de 56 archivos, no páginas React. Derivado del frontend original; 8 assets sin referencias eliminados, 4 botones simetrizados, ids/etiquetas/hooks sin cambios; paridad verificada por pruebas y build. |
| `src/` | `app/src/` — solo `app/` (el enrutador, equivalente técnico de `routes/web.php`) y `middleware.ts`. |
| `public/` | `app/public/` — assets de Next.js para el worker de la API. |

## Ruta rápida

1. Añada imágenes, CSS o JS del sitio a `app/Views/`.
2. Añada a `app/public/` los assets que necesita la app de la API.
3. Mantenga ambos conjuntos separados; los Workers sirven raíces distintas.

## Detalles

| Ubicación | Servido por | Notas |
|----------|-----------|-------|
| `app/Views/` | worker de assets estáticos `app/config/assets.wrangler.jsonc` | HTML, CSS, JS e imágenes del View. |
| `app/public/` | app de Next.js / `app/config/wrangler.api.jsonc` (expuesto como `app/wrangler.jsonc`) | Actualmente `logo.png`, usado en la generación del PDF de recibos. |
| `app/storage/` | No se sirve | Solo marcadores lógicos; consulte `app/storage/README.md`. |

## Lista de comprobación

- [ ] No se copió ningún asset del View a `app/public/`.
- [ ] `app/public/logo.png` sigue en su lugar para `cargarLogoPng`.

## Paso siguiente

Consulte `app/openspec/diagrams/deployment.md` para el diseño de dos Workers.
