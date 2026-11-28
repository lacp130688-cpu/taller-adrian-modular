# Política de configuración

**Decisión: `src/` es un monolito modular por capas según ADR 002 (`openspec/decisions/002-modular-monolith.md`), que supera a ADR 001 y conserva lo que sigue vigente.** La configuración vive en `config/`, con los archivos de nombre fijo en la raíz del repositorio, porque npm, Next.js, Wrangler y la CLI de OpenNext los resuelven desde el directorio actual. `taller-adrian-mvc/` contiene solo `src/`. Las capas compartidas `domain/`, `application/`, `infrastructure/` e `interfaces/` están en la raíz, al igual que `modules/` y `app/api/` (50 adaptadores `route.ts`). Los servicios y controladores por rebanada viven en `modules/*/application/use-cases/` y `modules/*/interfaces/http/controllers/`. Las antiguas carpetas `routes/` y `vendor/` se eliminaron.

| Carpeta del diagrama | Ubicación real |
|----------------|---------------|
| `Controllers/`, `Models/`, `Services/`, `Core/`, `Helpers/`, `Middleware/` | `modules/*/interfaces/http/controllers/`, `infrastructure/persistence/`, `modules/*/application/use-cases/`, `infrastructure/core/`, `infrastructure/helpers/` e `interfaces/http/middleware/` — equivalencia actual por capa. |
| `domain/`, `application/`, `infrastructure/`, `interfaces/`, `config/` | raíz del repositorio — capas del monolito modular (ADR 002). |
| `Views/` | `Views/` — View Worker estático de 97 archivos rastreados, no páginas React. |
| `routes/` | `app/api/**/route.ts` — 50 adaptadores delgados, sin cambios de URL. |
| `src/` | raíz del repositorio: `app/`, capas compartidas, `modules/`, `Views/` y `middleware.ts`. |

Esto no implica que no haya archivos del framework: npm, Next.js, Wrangler, Vitest y OpenNext imponen nombres y ubicaciones fijos.

## Ruta rápida

1. Ejecute todos los comandos desde la raíz del repositorio (`taller-adrian-mvc/src/`).
2. Modifique la configuración de Next.js o TypeScript en `next.config.mjs` o `tsconfig.json`.
3. Modifique la configuración del API Worker en `config/wrangler.api.jsonc`; el `wrangler.jsonc` de la raíz solo sirve como nombre de descubrimiento.
4. Modifique el destino de OpenNext en `config/open-next.config.ts`; el archivo de la raíz es una reexportación de tres líneas.
5. Modifique la detección de pruebas en `config/vitest.backend.config.mjs` o `config/vitest.view.config.mjs`.

## Detalles

| Archivo | Ubicación | Propósito |
|------|----------|---------|
| `next.config.mjs` | raíz del repositorio | Ajustes de Next.js 14, incluido el número limitado de CPU usado en los builds. |
| `tsconfig.json` | raíz del repositorio | Configuración completa del compilador y alias de compatibilidad `@/`. `tsBuildInfoFile` apunta a `storage/cache/tsconfig.tsbuildinfo`. |
| `wrangler.api.jsonc` | `config/` (esta carpeta) | Nombre del API Worker, `RATE_LIMIT_KV`, `nodejs_compat` y los assets de OpenNext. |
| `wrangler.jsonc` | raíz del repositorio (enlace simbólico de archivo relativo) | Enlace relativo a `config\wrangler.api.jsonc`; descubre la configuración de la API desde la raíz del proyecto y sigue funcionando si se mueve la carpeta. |
| `open-next.config.ts` | `config/` (esta carpeta) | Destino de Cloudflare usado por el build de OpenNext. |
| `open-next.config.ts` | raíz del repositorio (adaptador) | Reexportación de tres líneas de la configuración anterior para la CLI. |
| `eslintrc.json` | `config/` (esta carpeta) | Reglas de ESLint; `npm run lint` pasa `--config config/eslintrc.json`. |
| `assets.wrangler.jsonc` | `config/` (esta carpeta) | View Worker estático; `"directory": "../Views"` resuelve a `Views/`. |
| `vitest.backend.config.mjs` | `config/` (esta carpeta) | Detección de la suite de API en `tests/Unit/` y `tests/Feature/`. |
| `vitest.view.config.mjs` | `config/` (esta carpeta) | Detección de la suite del View Worker en `tests/Views/`. |
| `.env` / `.env.example` | raíz del repositorio | Secretos locales reales y la plantilla versionada. `.env.local` y `.env.local.example` se eliminaron. |
| `env.ts` | `config/` (esta decisión) | Fachada tipada sobre las lecturas de variables existentes; no renombra, no añade credenciales y no modifica a los lectores actuales. |

### Correspondencia con los diagramas

Los diagramas de OpenSpec usan nombres de configuración conceptuales. Esta pila los corresponde a los archivos anteriores:

| Referencia del diagrama | Equivalente existente |
|-------------------|----------------------|
| `config/app.ts` | `next.config.mjs` y `config/open-next.config.ts` |
| `config/database.ts` | `.env.example` más `database/README.md` |
| `config/routes.ts` | `openspec/api/endpoints.md` más `middleware.ts` |
| `wrangler.toml` | `wrangler.jsonc` (enlace simbólico relativo a `config/wrangler.api.jsonc`) — Wrangler 4 + OpenNext 1.15 descubren JSONC aquí y el main del worker es `.open-next/worker.js`; renombrarlo a `.toml` rompería el descubrimiento. |
| `next.config.ts` | `next.config.mjs` — Next.js 14.2.35 carga la configuración ESM; este proyecto no compila una configuración next en TypeScript, así que renombrarla a `.ts` rompería el build. |

## Verificación

Ejecute estos desde la raíz del repositorio (`taller-adrian-mvc/src/`):

```bash
.\node_modules\.bin\tsc.cmd --noEmit
npm test
npm run test:api
npm run build
.\node_modules\.bin\opennextjs-cloudflare.cmd build
```

## Lista de comprobación

- [ ] Los adaptadores de configuración de la raíz siguen resolviendo a archivos de esta carpeta.
- [ ] `wrangler.jsonc` es un enlace simbólico de archivo relativo a `config\wrangler.api.jsonc`, no una ruta absoluta.
- [ ] `node_modules/` es un directorio real en la raíz del proyecto (493 entradas); `vendor/` no existe.
- [ ] No existe el enlace `frontend`; las pruebas protegidas leen `../../../Views/...` directamente.
- [ ] Los alias de ruta en `tsconfig.json` resuelven las capas en la raíz del repositorio (`@/domain/*` → `./domain/*`, `@/application/*` → `./application/*`, `@/infrastructure/*` → `./infrastructure/*`, `@/interfaces/*` → `./interfaces/*`, `@/config/*` → `./config/*`), antes de `@/lib/*`; `@/app/api/*` apunta a `./app/api/*`.
- [ ] `src/domain/**` y `src/application/**` no importan `next`, `@supabase/`, `@/lib/`, `@/Models/`, `@/Core/`, `node:` ni `process.env`; el guard lo comprueba `tests/Unit/arquitectura/dependencias-capas.test.ts`.
- [ ] `.env` está presente en local y es ignorado; solo `.env.example` se versiona como plantilla.

## Paso siguiente

Consulte `openspec/decisions/002-modular-monolith.md` para la vigencia de ADR 001, `openspec/diagrams/architecture.md` para el mapa de capas y `openspec/diagrams/deployment.md` para los dos Workers.
