# Política de configuración

**Decisión: `app/` es un monolito modular por capas; ADR 002 (`openspec/decisions/002-modular-monolith.md`) supera a ADR 001 y conserva lo que sigue vigente.** La configuración vive en `app/config/`, con los archivos de herramientas de nombre fijo en la raíz del proyecto `app/`, porque npm, Next.js, Wrangler y la CLI de OpenNext los resuelven desde el directorio actual. `taller-adrian-mvc/` sigue conteniendo solo `app/`. La carpeta `src/` aloja el enrutador `app/`, el adaptador `middleware.ts` y las capas `domain/`, `application/`, `infrastructure/`, `interfaces/` y `config/`. Las antiguas carpetas `app/routes/` y `app/vendor/` se eliminaron.

| Carpeta del diagrama | Ubicación real |
|----------------|---------------|
| `Controllers/`, `Models/`, `Services/`, `Core/`, `Helpers/`, `Middleware/` | `app/<layer>/` — capas MVC vigentes. |
| `domain/`, `application/`, `infrastructure/`, `interfaces/`, `config/` | `app/src/<layer>/` — capas del monolito modular (ADR 002). |
| `Views/` | `app/Views/` — View Worker estático de 56 archivos, no páginas React. |
| `routes/` | `app/src/app/api/**/route.ts` — 50 adaptadores delgados, sin cambios de URL. |
| `src/` | `app/src/` — enrutador, `middleware.ts` y las cinco capas nuevas. |

Esto no implica que no haya archivos del framework: npm, Next.js, Wrangler, Vitest y OpenNext imponen nombres y ubicaciones fijos.

## Ruta rápida

1. Ejecute todos los comandos desde `taller-adrian-mvc/app/`.
2. Modifique la configuración de Next.js o TypeScript en `app/next.config.mjs` o `app/tsconfig.json`.
3. Modifique la configuración del API Worker en `app/config/wrangler.api.jsonc`; el `wrangler.jsonc` de la raíz solo sirve como nombre de descubrimiento.
4. Modifique el destino de OpenNext en `app/config/open-next.config.ts`; el archivo de la raíz es una reexportación de tres líneas.
5. Modifique la detección de pruebas en `app/config/vitest.backend.config.mjs` o `app/config/vitest.view.config.mjs`.

## Detalles

| Archivo | Ubicación | Propósito |
|------|----------|---------|
| `next.config.mjs` | `app/` (raíz del proyecto) | Ajustes de Next.js 14, incluido el número limitado de CPU usado en los builds. |
| `tsconfig.json` | `app/` (raíz del proyecto) | Configuración completa del compilador y alias de compatibilidad `@/`. `tsBuildInfoFile` apunta a `storage/cache/`. |
| `wrangler.api.jsonc` | `app/config/` (esta carpeta) | Nombre del API Worker, `RATE_LIMIT_KV`, `nodejs_compat` y los assets de OpenNext. |
| `wrangler.jsonc` | `app/` (enlace simbólico de archivo relativo) | Enlace relativo a `config\wrangler.api.jsonc`; descubre la configuración de la API desde la raíz del proyecto y sigue funcionando si se mueve la carpeta. |
| `open-next.config.ts` | `app/config/` (esta carpeta) | Destino de Cloudflare usado por el build de OpenNext. |
| `open-next.config.ts` | `app/` (adaptador) | Reexportación de tres líneas de la configuración anterior para la CLI. |
| `eslintrc.json` | `app/config/` (esta carpeta) | Reglas de ESLint; `npm run lint` pasa `--config config/eslintrc.json`. |
| `assets.wrangler.jsonc` | `app/config/` (esta carpeta) | View Worker estático; `"directory": "../Views"` resuelve a `app/Views/`. |
| `vitest.backend.config.mjs` | `app/config/` (esta carpeta) | Detección de la suite de API en `tests/Unit/` y `tests/Feature/`. |
| `vitest.view.config.mjs` | `app/config/` (esta carpeta) | Detección de la suite del View Worker en `tests/Views/`. |
| `.env` / `.env.example` | `app/` (raíz del proyecto) | Secretos locales reales y la plantilla versionada. `.env.local` y `.env.local.example` se eliminaron. |
| `env.ts` | `app/src/config/` (esta decisión) | Fachada tipada sobre las lecturas de variables existentes; no renombra, no añade credenciales y no modifica a los lectores actuales. |

### Correspondencia con los diagramas

Los diagramas de OpenSpec usan nombres de configuración conceptuales. Esta pila los corresponde a los archivos anteriores:

| Referencia del diagrama | Equivalente existente |
|-------------------|----------------------|
| `config/app.ts` | `app/next.config.mjs` y `app/config/open-next.config.ts` |
| `config/database.ts` | `app/.env.example` más `app/database/README.md` |
| `config/routes.ts` | `app/openspec/api/endpoints.md` más `app/src/middleware.ts` |
| `wrangler.toml` | `app/wrangler.jsonc` (enlace simbólico relativo a `config/wrangler.api.jsonc`) — Wrangler 4 + OpenNext 1.15 descubren JSONC aquí y el main del worker es `.open-next/worker.js`; renombrarlo a `.toml` rompería el descubrimiento. |
| `next.config.ts` | `app/next.config.mjs` — Next.js 14.2.35 carga la configuración ESM; este proyecto no compila una configuración next en TypeScript, así que renombrarla a `.ts` rompería el build. |

## Verificación

Ejecute estos desde `taller-adrian-mvc/app/`:

```bash
.\node_modules\.bin\tsc.cmd --noEmit
npm test
npm run test:api
npm run build
.\node_modules\.bin\opennextjs-cloudflare.cmd build
```

## Lista de comprobación

- [ ] Los adaptadores de configuración de la raíz siguen resolviendo a archivos de esta carpeta.
- [ ] `app/wrangler.jsonc` es un enlace simbólico de archivo relativo a `config\wrangler.api.jsonc`, no una ruta absoluta.
- [ ] `app/node_modules/` es un directorio real en la raíz del proyecto (493 entradas); `app/vendor/` no existe.
- [ ] No existe el enlace `frontend`; las pruebas protegidas leen `../../../Views/...` directamente.
- [ ] Los alias de ruta en `app/tsconfig.json` resuelven las capas en la raíz de `app/` y los cinco alias nuevos (`@/domain/*`, `@/application/*`, `@/infrastructure/*`, `@/interfaces/*`, `@/config/*`) resuelven dentro de `app/src/`, antes de `@/lib/*`; `@/app/api/*` sigue apuntando a `./src/app/api/*`.
- [ ] `src/domain/**` y `src/application/**` no importan `next`, `@supabase/`, `@/lib/`, `@/Models/`, `@/Core/`, `node:` ni `process.env`; el guard lo comprueba `tests/Unit/arquitectura/dependencias-capas.test.ts`.
- [ ] `.env` está presente en local y es ignorado; solo `.env.example` se versiona como plantilla.

## Paso siguiente

Consulte `app/openspec/decisions/002-modular-monolith.md` para la vigencia de ADR 001, `app/openspec/diagrams/architecture.md` para el mapa de capas y `app/openspec/diagrams/deployment.md` para los dos Workers.
