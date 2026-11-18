# Diagrama de arquitectura

**Las capas MVC son la estructura de primer nivel en `app/`; `src/` es solo el adaptador del framework Next.js.** `taller-adrian-mvc/` contiene exactamente un elemento hijo, `app/`, que es la raíz del proyecto Next.js. Las siete capas MVC están en la raíz de `app/`. `src/` contiene exactamente dos entradas: `app/` (el enrutador de Next.js) y `middleware.ts` (el adaptador de middleware). Hay un View worker estático, un worker de API de OpenNext y Supabase detrás de la capa de Modelos.

## Mapa de carpetas del diagrama

| Carpeta del diagrama | Ubicación real |
|----------------------|----------------|
| `Controllers/` | `app/Controllers/` — 50 manejadores reales, uno por ruta de API. |
| `Models/` | `app/Models/` — repositorios; los tipos de dominio en `app/Models/types/`. |
| `Services/` | `app/Services/` — servicios de aplicación. |
| `Core/` | `app/Core/` — infraestructura transversal. |
| `Helpers/` | `app/Helpers/` — utilidades puras y esquemas. |
| `Middleware/` | `app/Middleware/` — CORS y limitación de velocidad por ventana fija. |
| `Views/` | `app/Views/` — el View Worker estático de 56 archivos, **no** páginas React. Derivado del frontend original; 8 recursos sin referencias eliminados y 4 botones de auth/hero/citas con relleno simétrico; todas las funcionalidades, ids, etiquetas y hooks de JS permanecen sin cambios. La paridad funcional se verificó con la suite completa de pruebas y la compilación. |
| `routes/` | `app/src/app/api/**/route.ts` — el enrutador de Next.js, el equivalente técnico de `routes/web.php` en Laravel; solo reexportaciones delgadas. |
| `src/` | `app/src/` — solo `app/` y `middleware.ts`. |
| `config/`, `database/`, `public/`, `storage/`, `tests/`, `openspec/` | Raíz de `app/`, sin cambios. |

La decisión de la Fase 9 del propietario conserva los nombres reales de la stack que se indican a continuación; los nombres del diagrama son solo conceptuales y no son archivos que deban crearse.

| Nombre del diagrama | Nombre real | Motivo |
|---------------------|-------------|--------|
| `wrangler.toml` | `app/wrangler.jsonc` (enlace simbólico relativo a `config/wrangler.api.jsonc`) | Wrangler 4 + OpenNext 1.15 detectan JSONC aquí y el punto de entrada del worker es `.open-next/worker.js`; renombrar a `.toml` rompería la detección. |
| `next.config.ts` | `app/next.config.mjs` | Next.js 14.2.35 carga la configuración ESM; este proyecto no compila una configuración next en TypeScript, por lo que renombrar a `.ts` rompería la compilación. |
| capas bajo `src/` | capas en la raíz de `app/`; `src/` es solo el adaptador | Decisión de la Fase 9: las capas MVC son la estructura visible de primer nivel; `src/app` es el equivalente técnico de `routes/web.php` (sus archivos `route.ts` son reexportaciones de una línea de los controladores reales) y `src/middleware.ts` es el adaptador del framework. `Views/` sigue siendo el View Worker estático de 56 archivos, derivado del frontend original; 8 recursos sin referencias eliminados, 4 botones simetrizados, ids/etiquetas/hooks sin cambios; paridad verificada mediante pruebas y compilación; no son páginas React. |

Esto no afirma que no haya archivos del framework. npm, Next.js, Wrangler, Vitest y OpenNext imponen nombres y ubicaciones fijos; se enumeran a continuación con sus motivos.

## Ruta rápida

1. El worker de Views sirve HTML/CSS/JS desde `app/Views/`.
2. El worker de API recibe las llamadas `/api/*` y ejecuta CORS y la limitación de velocidad en `app/Middleware/middleware.ts` a través del adaptador requerido `app/src/middleware.ts`.
3. Cada archivo `app/src/app/api/**/route.ts` solo reexporta manejadores de `app/Controllers/`.
4. Los controladores gestionan las solicitudes; los servicios se encargan de la orquestación; los modelos del acceso a datos; Core y Helpers aportan código transversal.

## Detalles

```mermaid
flowchart LR
  Browser -->|HTML/CSS/JS| ViewWorker["Worker de Views<br/>app/config/assets.wrangler.jsonc"]
  Browser -->|fetch /api/*| ApiWorker["Worker de API<br/>app/wrangler.jsonc (enlace simbólico)"]
  ApiWorker --> Config["Configuración física<br/>app/config/wrangler.api.jsonc"]

  subgraph ApiWorker
    MW["Middleware<br/>app/Middleware + app/src/middleware.ts"]
    AD["Adaptadores de rutas<br/>app/src/app/api/**/route.ts"]
    C["Controladores<br/>app/Controllers/"]
    S["Servicios<br/>app/Services/"]
    M["Modelos<br/>app/Models/"]
    K["Core + Helpers<br/>app/Core, app/Helpers"]
    MW --> AD --> C --> S --> M
    K -.-> C
    K -.-> S
    K -.-> M
  end

  M --> Supabase["Supabase<br/>Postgres + Auth + Storage"]
```

### Mapa de capas

| Área | Ubicación | Función |
|------|-----------|---------|
| Controladores | `app/Controllers/*.controller.ts` | Los 50 manejadores reales: análisis de solicitudes, comprobaciones de autenticación y respuestas. Un archivo plano por ruta de API. |
| Rutas | `app/src/app/api/**/route.ts` | 50 adaptadores delgados. Next.js deriva las URL de estas rutas; aquí no hay lógica de negocio. |
| Modelos | `app/Models/` | Repositorios y utilidades compartidas de repositorio; solo acceso a la base de datos. Los tipos de dominio están en `app/Models/types/`. |
| Servicios | `app/Services/` | Servicios de aplicación; orquestan repositorios y validaciones. |
| Core | `app/Core/` | `auth/`, `config/`, `errors/`, `supabase/` y `rate-limit.ts`. Infraestructura transversal. |
| Helpers | `app/Helpers/` | `validations/`, `utils/` y `pdf/`. Utilidades puras y esquemas. |
| Middleware | `app/Middleware/middleware.ts` | Cabeceras CORS y limitación de velocidad por ventana fija. `app/src/middleware.ts` es el adaptador delgado requerido. |
| Views | `app/Views/` | El worker estático real: HTML, CSS, JS, imágenes, `lib/`, manifiestos y `_headers`. 56 archivos, derivados del frontend original; 8 recursos sin referencias eliminados, 4 botones simetrizados, ids/etiquetas/hooks sin cambios; paridad verificada mediante pruebas y compilación. No son páginas React. |
| Config | `app/config/`, `app/next.config.mjs`, `app/tsconfig.json` | Archivos de configuración física que se resuelven por ruta explícita, además de los dos archivos del framework en la raíz que Next.js debe ver. |
| Public | `app/public/` | Recurso estático servido por la aplicación Next.js (`logo.png` para los PDF de recibos). |
| Storage | `app/storage/` | Marcadores de posición estructurales para registros, caché y sesiones; la caché incremental de TypeScript también está en `storage/cache/`. |
| Database | `app/database/`, `app/Models/` | Migraciones, Edge Functions, scripts y acceso tipado a repositorios. |
| Tests | `app/tests/Unit/`, `app/tests/Feature/`, `app/tests/Views/` | Suites de Vitest, seleccionadas con las configuraciones de `app/config/`. |
| Dependencias | `app/node_modules/` | El único árbol físico de npm: un directorio real en la raíz del proyecto (493 entradas). No existe la carpeta `vendor/`. |
| OpenSpec | `app/openspec/` | Especificaciones, diagramas, contrato de API, resumen de la base de datos, decisiones y registro de cambios. |

### Enlaces de compatibilidad

Estas entradas son adaptadores de la cadena de herramientas, no capas MVC. Existen porque una CLI o el framework resuelve un nombre fijo desde la raíz del proyecto.

| Entrada | Destino | Motivo |
|---------|---------|--------|
| `app/wrangler.jsonc` (enlace simbólico de archivo relativo) | `config\wrangler.api.jsonc` | Wrangler detecta `wrangler.jsonc` desde el directorio actual; el destino relativo mantiene el enlace válido cuando se mueve la carpeta. |
| `app/open-next.config.ts` (adaptador de 3 líneas) | `./config/open-next.config` | La CLI de OpenNext resuelve ese nombre de archivo desde la raíz del proyecto; la implementación permanece en `config/`. |
| `app/src/middleware.ts` (adaptador) | `app/Middleware/middleware.ts` | Next.js solo detecta el middleware en la raíz del proyecto o junto a `src/app/`. |

`app/node_modules/` no es un adaptador: es el directorio real de dependencias de npm requerido en la raíz del proyecto. Una disposición anterior movió el árbol a `app/vendor/node_modules/` y usó una unión en la raíz para resolver los paquetes. `next build` vaciaba repetidamente ese árbol (493 → 0 entradas) y rompía el proyecto, por lo que la mudanza se revirtió y `app/vendor/` se eliminó por completo más adelante: `app/node_modules/` sigue siendo un directorio real en la raíz del proyecto.

No existe ningún enlace ni directorio `frontend`. Las pruebas protegidas leen `../../../Views/...` directamente; solo cambiaron las cadenas de ruta cuando el View worker volvió a la raíz de `app/`, y las aserciones y la lógica de las pruebas permanecen sin cambios.

### Restricciones

- npm resuelve los paquetes desde `app/node_modules/`, por lo que el árbol debe permanecer en la raíz del proyecto. Reubicarlo bajo `vendor/` con una unión en la raíz se revirtió porque `next build` lo vaciaba (493 → 0 entradas); después se eliminó `vendor/`.
- El App Router de Next.js es propietario de `app/src/app/api/**/route.ts`; mover esos archivos cambiaría las URL públicas, por lo que solo sus contenidos son reexportaciones.
- `app/tsconfig.json` sigue siendo una configuración completa en la raíz del proyecto. Un esqueleto de solo `extends` falló con `Cannot read properties of undefined (reading 'push')` en `next/dist/lib/typescript/writeConfigurationDefaults.js`, porque Next.js lee y modifica `include` durante la compilación.
- `tsconfig.tsbuildinfo` se redirige a `app/storage/cache/tsconfig.tsbuildinfo`; no queda ninguna caché del compilador en la raíz del proyecto.
- `next.config.mjs` mantiene `distDir` en el valor predeterminado `.next`. Moverlo a `storage/cache/.next` hizo que OpenNext fallara con `ENOENT ... app\.next\server\middleware-manifest.json`.
- `.open-next/` permanece en la raíz del proyecto porque `@opennextjs/aws/dist/build/helper.js` fija `path.join(buildOutputPath, ".open-next")`; Wrangler consume `.open-next/worker.js` y `.open-next/assets`.
- Las importaciones heredadas `@/lib/...` siguen resolviéndose mediante alias explícitos en `app/tsconfig.json`, por lo que los archivos movidos conservaron su texto de importación y su comportamiento originales.
- Los siete archivos de tipos de dominio están en `app/Models/types/`; `@/types/*` y `@/types` apuntan allí.
- La API se compila con `npm run build` (OpenNext) y `opennextjs-cloudflare build`, y se despliega con la configuración del worker de API. La View se despliega por separado con `app/config/assets.wrangler.jsonc`; su `"directory": "../Views"` resuelve a `app/Views/`.

### Archivos requeridos por la cadena de herramientas (no son capas MVC)

Estas entradas conservan su nombre y su ubicación porque npm o el framework las resuelven allí.

| Entrada | Motivo de su permanencia |
|---------|--------------------------|
| `package.json`, `package-lock.json` | Manifiesto y archivo de bloqueo de npm: scripts, conjunto de dependencias e instalaciones reproducibles. |
| `node_modules/` | Directorio real en `app/`; npm requiere el árbol de dependencias en la raíz del proyecto. La reubicación en `vendor/` se revirtió. |
| `tsconfig.json` | Opciones del compilador de TypeScript y los alias `@/`; debe ser una configuración completa en la raíz del proyecto. |
| `next-env.d.ts` | Generado por Next.js para declarar los tipos ambientales del framework. |
| `next.config.mjs` | Next.js lee este archivo desde la raíz del proyecto durante el desarrollo y la compilación. |
| `src/app/` | App Router de Next.js; los nombres de carpeta aquí definen las URL públicas `/api`. |
| `src/middleware.ts` | Next.js solo detecta el middleware en la raíz del proyecto o junto a `src/app/`. |
| `.next/` | Salida de compilación predeterminada de Next.js; OpenNext lee sus manifiestos desde esta ruta fija. |
| `.open-next/` | OpenNext fija el nombre del directorio de salida en la raíz del proyecto; Wrangler lee desde aquí el worker y los recursos. |
| `open-next.config.ts` | Adaptador de raíz de tres líneas que reexporta `./config/open-next.config` para la CLI. |
| `wrangler.jsonc` | Enlace simbólico de archivo relativo a `config\wrangler.api.jsonc`, requerido para la detección de Wrangler desde la raíz del proyecto. |
| `config/eslintrc.json` | Configuración de ESLint; `npm run lint` pasa `--config config/eslintrc.json`. |
| `.gitignore` | Reglas de exclusión detectadas desde la raíz del proyecto; ignora los archivos de entorno reales y permite solo `.env.example`. |
| `.env`, `.env.example` | Secretos locales y la plantilla versionada. Ambos se cargan desde la raíz del proyecto. |
| `config/vitest.view.config.mjs`, `config/vitest.backend.config.mjs` | Se proporciona a Vitest una ruta `--config` explícita; los patrones `include` se resuelven desde `app/`. |
| `config/` | Rutas `--config` explícitas y detección de Wrangler/OpenNext; admite los adaptadores de la raíz. |

### Artefactos de compilación generados

`npm run build` genera `app/.next/`; TypeScript escribe `app/storage/cache/tsconfig.tsbuildinfo`; la compilación de OpenNext genera `app/.open-next/`. Estos elementos se ignoran en el control de versiones y se dejan intencionalmente en su lugar para que el worker pueda inspeccionarse y verificarse sin volver a compilarlo.

## Lista de verificación

- [ ] `taller-adrian-mvc/` contiene exactamente un elemento hijo: `app/`.
- [ ] Las siete capas MVC existen en la raíz de `app/`: `Controllers/` 50, `Models/` 18, `Services/` 10, `Core/` 10, `Helpers/` 17, `Middleware/` 1 y `Views/` 56.
- [ ] `src/` contiene exactamente dos entradas: `app/` y `middleware.ts`.
- [ ] `app/src/app/api` contiene 50 adaptadores `route.ts`.
- [ ] `app/Views/` contiene el worker de Views real de 56 archivos, derivado del frontend original; 8 recursos sin referencias eliminados, 4 botones simetrizados, ids/etiquetas/hooks sin cambios; paridad verificada mediante pruebas y compilación.
- [ ] `app/node_modules/` es un directorio real en la raíz del proyecto (493 entradas) y `app/vendor/` no existe.
- [ ] No existe ninguna carpeta `routes/` ni `vendor/` en la raíz de `app/`.
- [ ] No queda ningún enlace `frontend` ni cadena de ruta `frontend/`; las pruebas protegidas leen `../../../Views/...` directamente.
- [ ] `app/wrangler.jsonc` es un enlace simbólico de archivo relativo a `config\wrangler.api.jsonc`.
- [ ] Se ejecutaron `tsc --noEmit`, ambas líneas base de Vitest, `npm run build` y la compilación de OpenNext después de la reestructuración.

## Siguiente paso

Consulte [mvc-flow.md](mvc-flow.md) para la secuencia por solicitud y [deployment.md](deployment.md) para los dos Workers.
