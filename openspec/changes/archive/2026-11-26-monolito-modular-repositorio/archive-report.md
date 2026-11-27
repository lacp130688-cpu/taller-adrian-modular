```yaml
schema: gentle-ai.archive-report/v1
change: monolito-modular-repositorio
artifact_store: openspec
artifact: archive-report
phase: sdd-archive
language: es (prosa neutra profesional; identificadores, rutas y comandos en inglés)
final_state: closed-at-archive
verdict: pass
sdd_verify_validate: valid=true
evidence_revision: sha256:881f76f1b4afca95f4700bb42d89ca5060038237a29cf81b3c4c3096b2c081c5
tasks_complete: 54/54
requirements: 10/10
scenarios: 10/10
blockers: 0
critical_findings: 0
warnings_retained: true
suggestions_retained: true
reviewGate: absent
native_status_nextRecommended: archive
native_status_archive: ready
native_status_blockedReasons: []
actionContext_mode: repo-local
delivery_strategy: stacked-to-main
commits_local: 10
commits_pushed: 0
pull_requests: 0
deployments: 0
source_or_test_modified_in_this_phase: false
repo_root: D:\Edit\taller-adrian-mvc\app
```

# Archive Report: `monolito-modular-repositorio`

**Change**: `monolito-modular-repositorio`
**Repo/root**: `D:\Edit\taller-adrian-mvc\app`
**Artifact store**: `openspec`
**Modo**: `sdd-archive`, alcance acotado: solo se escribe este artefacto `archive-report.md` bajo `openspec/changes/monolito-modular-repositorio/`.
**Estado final**: cerrado con `verdict: pass`, sin `CRITICAL`, sin bloqueadores, `54/54` tareas, `AM-01`–`AM-10` `COMPLIANT`, puerta nativa `archive: ready`, `nextRecommended: archive`, `blockedReasons` vacío, `reviewGate` estructuralmente ausente.

Este reporte es el registro terminal del ciclo y describe el estado **al cierre**, no instantáneas intermedias. Los artefactos `apply-progress.md` y `verify-report.md` son instantáneas intermedias (rango más bajo en la jerarquía de autoridad final); las afirmaciones `pending`, `blocked` u `open gap` en ellos valen solo para su momento de escritura. Los hechos de estado final del prompt de lanzamiento del orquestador son la cuenta más reciente y tienen prioridad sobre esas instantáneas; los números finales (pruebas, warnings, issues abiertos) se toman de la fuente de mayor rango que los cubra. No se reescribe evidencia histórica.

---

## 1. Qué se entregó

Cambio `monolito-modular-repositorio`: convertir la aplicación Next.js 14 + Supabase existente en un **monolito modular por capas** sin cambio funcional observable, conservando intacto el contrato HTTP congelado (ADR 002, estrategia A). No se crean capacidades nuevas ni cambios de API (la propuesta declara "Capacidades: Ninguna / Ninguna: API congelada").

### Estructura

- Capas nuevas bajo `app/src/`, junto a `src/app/` (raíz no movida; sin rebase de `@/`):
  - `src/domain/` — contratos y tipos propios (`entities`, `value-objects`, `ports`); sin `next`, `@supabase/*`, `@/lib/*`, `@/Models/*`, `@/Services/*`, `@/Controllers/*`, `@/Core/*`, `@/Helpers/*`, `node:*`, `cloudflare`, `process.env`. Sin entidades nuevas ni extracción de servicios; reglas `LIKE` y de normalización permanecen en servicios.
  - `src/application/` — puertos (`*Port`) y casos de uso delgados (`use-cases`); `application/errors` con `ErrorAplicacion`; sin errores HTTP, sin casos de uso ajenos, sin SQL/RLS/credenciales; `application` no importa `Core/errors`.
  - `src/infrastructure/` — adaptadores `Supabase*` que **delegan** en `Models/*` sin SQL, RLS, credenciales ni despliegue; `constructor(delegate = new XxxRepository())` inyectable; `satisfies XxxPort`; sin `as unknown as`.
  - `src/interfaces/http/` — `controllers/` y `middleware/` como fachadas delgadas por identidad de reexportación; `errors/mapper.ts` con `toApiError` convierte `ErrorAplicacion` a `ApiError` conservando `statusCode`, `code`, `message`, `details`, `datos` (omitido si no hay payload); `toJSON` byte a byte; servicios heredados siguen lanzando `ApiError`; `ApiError` intacto; boundary `handleApiError`.
  - `src/config/env.ts` (creado en el corte 9) — fachada tipada sobre las lecturas existentes; mismos ocho nombres de variable, mismo orden de fallback de tres pasos, mismo recorte, misma normalización de `CORS_ORIGINS`, mismo contenedor; no renombra, no cambia valores ni credenciales; no rewiring de lectores existentes.
- `tsconfig.json`: **cinco alias nuevos insertados antes de `"@/lib/*"`**: `@/domain/*`, `@/application/*`, `@/infrastructure/*`, `@/interfaces/*`, `@/config/*`. Sin mover `package.json`, sin rebase `@/`, sin mover raíz, **sin crear `openspec/config.yaml`**, sin tocar herramientas.
- **Nueve rebanadas de dominio** + corte 0 + corte 9 cierre. `cliente` primero; `repuesto` + `inventario` juntos. Por rebanada: puerto + adaptador delegado + caso de uso delgado + prueba de contrato con `satisfies`, `as unknown as` retirado por rebanada.
  - `cliente`
  - `auth`/`usuario` (`AutenticacionPort`, `GestionCuentasPort`, `RevocacionSesionesPort`, `CrearCuentaCompensada`; sin tocar Auth ni `cliente.auth_uid`; 400/401/409 byte-estables; sin rewiring `Core/auth/*` ni `src/app/api/_lib/crear-cuenta.ts`)
  - `vehiculo` (`VehiculoRepositoryPort`, `AlmacenamientoFotosPort`, `BuscarVehiculos`; sin SQL/Storage en `application/`)
  - `horario-bloqueado` (`HorarioBloqueadoRepositoryPort`, `LecturaBloqueosPort`, `ConsultarBloqueos`; reglas `LIKE`/normalización en servicios; `LecturaBloqueosPort` reexportado, no duplicado)
  - `repuesto` + `inventario` (`RepuestoRepositoryPort`, `InventarioRepositoryPort`, `ConsultarStock`, vistas de lectura para `servicio`; revertir juntos)
  - `cita` (`CitaRepositoryPort` con 14 operaciones, `LecturaVehiculosPort`, `LecturaBloqueosPort`, `LecturaServiciosPort`, `OrdenServicioPort extends LecturaServiciosPort`, `LecturaCitasPort`; cuatro parámetros tipados de `CitaService`; `cancelarVencidas`, `alertas`, `confirmar` delegan; sin importar casos de `servicio`)
  - `servicio` (`ServicioRepositoryPort`, `LecturaCitasPort` = `Pick<CitaRepositoryPort,"obtenerPorId">`, `LecturaBloqueosPort`, `LecturaVehiculosPort`, `LecturaRepuestosPort`, inventario `Pick<InventarioRepositoryPort,"stockDeRepuesto"|"crearMovimiento">`, `OrdenServicioPort`; cinco parámetros tipados de `ServicioService`; `listar`, `crear`, `listarConsumos`, `guardarCierre` delegan; aritmética de costos en el servicio; `tiempo_trabajo: 0` en creación)
  - `comentario` (`ComentarioRepositoryPort` + `contar`, `LecturaCitasAtendidasPort`, `LecturaClientesPort` = `Pick<ClientePort,"obtenerPorId">`, `PublicarComentario`, `ListarComentarios`, moderación; regla de dos citas atendidas; 403; 204 vacío; sin casos ajenos)
- **Ciclo `cita` ↔ `servicio` roto** por vistas de lectura `LecturaServiciosPort`, `LecturaCitasPort`, `LecturaBloqueosPort`, `LecturaVehiculosPort`; sin cross-imports en `src/application/use-cases`; `CitaService` no importa `ServicioService` y viceversa; sin tocar SQL, RLS, credenciales, `route.ts` ni otros dominios.
- **Guard de arquitectura activo**: `tests/Unit/arquitectura/dependencias-capas.test.ts` (`scanLayers(process.cwd()) = []`) + `no-restricted-imports` en `config/eslintrc.json` con la misma lista sobre `src/domain/**/*.ts` y `src/application/**/*.ts`; `process.env` solo lo detecta la prueba; `tests/Unit/arquitectura/closure-boundaries.test.ts`; `tests/Unit/arquitectura/comentario-boundary.test.ts`.
- **`as unknown as` retirado por rebanada**: 0 en `src/domain`/`src/application`, 0 en archivos de rebanada; no se añaden coerces; remanentes preexistentes sin cambio funcional en árbol rastreado (8): 2 `Controllers/*-pdf` (`pdfBytes as unknown as BodyInit`), 5 `tests/Unit/services/recibo-pdf.service.test.ts`, 1 mención en texto ADR 002. (La propuesta registró 66 ocurrencias iniciales; `apply-progress` traza el conteo por rebanada.)
- **Contrato congelado**: **50 `route.ts`** bajo `src/app/api` **no movidos**; 50 URL, métodos, códigos, envolturas (`success`/`data`/`message`, `meta`, `datos`, `details`, `toJSON`) byte-estables; `route.ts` reexporta; cero cambio de salida; `route_ts=50/50 unmoved`; `frozen_api_behavior=unchanged`. `route.ts`, controladores y respuestas no cambian; no se mueve raíz; `src/app` + `middleware.ts` intactos; proyecto original y respaldo intactos.
- **ADRs**: `openspec/decisions/002-modular-monolith.md` creado en el corte 9 — `Estado: Aceptado. Esta decisión supera a ADR 001 a partir del corte 9.`; referencia `openspec/decisions/001-use-mvc.md`; estrategia A; cinco alias antes de `@/lib/*`; capas; `satisfies`; vistas `Lectura*`; `ErrorAplicacion`→`ApiError`; guard + `no-restricted-imports`; `src/config/env.ts`; 50 `route.ts` byte-estables; **vigencia de ADR 001** preservada (controladores reales, `route.ts` reexportación, 50 URL, original/respaldo, alias explícitos `@/lib/*`, View Worker `app/Views/`); queda sin vigencia solo la afirmación de que `src/` contiene únicamente enrutador + `middleware`; **estrategia B diferida** (mover físicamente handlers a `Controllers/` y eliminar `app/src/app/api/**`, no descartada por principio). **ADR 001 no se modifica** (ver advertencias retenidas). ADR 002 supera a ADR 001 en lo que contradiga. `openspec/changes/**` no versionado. `config/README.md` y `openspec/specs/README.md` actualizados a monolito modular + ADR 002 + capas + `src/config/env.ts`; `openspec/diagrams/architecture.md` referenciado.
- **`Services/`** conserva API y reglas, recibe puertos, delega una operación; **`Models/*`** intactos; controladores reales en `app/Controllers/`; `Views/` View Worker intacto.

### Especificación (`arquitectura-modular`)

Delta `openspec/changes/monolito-modular-repositorio/specs/arquitectura-modular/spec.md`, `ADDED Requirements`, RFC 2119 (`DEBE`=MUST, `NO DEBE`=MUST NOT), Given/When/Then, IDs estables `AM-nn`, 10 requisitos / 10 escenarios, verificados `10/10` `COMPLIANT`:

- **AM-01 Contrato HTTP congelado**: 50 URL/métodos/códigos/envolturas byte-estables por corte; `route.ts` y controladores no se mueven ni cambian salida.
- **AM-02 Errores, autorización y propiedad**: autenticación, roles, propiedad, errores idénticos; `estado`/`rango` fuera; errores propios mapeados a `ApiError` en `src/interfaces/http`.
- **AM-03 Puertos sin cambio funcional**: puertos/adaptadores no alteran ningún resultado observable frente al servicio concreto; misma salida y efectos con doble o adaptador.
- **AM-04 Regla de dependencias y su aplicación**: `domain` contratos; `application` puertos+dominio; `infrastructure` Supabase/`Models/*`; `interfaces/http` frontera HTTP; `src/app` reexporta; prohibiciones; verificado con `dependencias-capas.test.ts` (`npm run test:api`) + `no-restricted-imports` (`npm run lint`).
- **AM-05 Dominio contractual y adaptadores**: `domain` solo contratos/tipos; sin entidades nuevas ni extracción; `LIKE`/normalización en servicios; adaptadores delegan en `Models/*`; sin SQL/RLS/credenciales/despliegue.
- **AM-06 Estrategia A sin rebase**: capas en `app/src/` junto a `src/app`; cinco alias antes de `@/lib/*`; sin rebase `@/`; sin mover raíz; sin `openspec/config.yaml`.
- **AM-07 Diez cortes reversibles**: cortes reversibles; `cliente` primero; nueve rebanadas; `repuesto`+`inventario` juntos; ADR 002 al cierre; reversión documentada por corte.
- **AM-08 Contrato por rebanada**: puerto + adaptador + caso de uso + prueba `satisfies`; `as unknown as` retirado por rebanada.
- **AM-09 Ciclo `cita`/`servicio`**: vistas de lectura `LecturaServiciosPort`, `LecturaCitasPort`, `LecturaBloqueosPort`, `LecturaVehiculosPort` rompen el ciclo; sin casos ajenos.
- **AM-10 Criterios de verificación**: cada corte pasa `tsc --noEmit`, `npm run test:api`, `npm test`, `npm run build` sin fallos nuevos respecto de la base; total verde no disminuye; rechazo de importaciones prohibidas activo.

*(Nota: el texto de `AM-10` en la spec todavía cita base `952` errores de `npm run lint` y `23` fallos de `test:api`; la paridad medida final es `npm test` 15/53, `lint` 951, `test:api` 801/801. Ver advertencia retenida. La spec no se edita en este alcance.)*

### Diseño (resumen)

Estrategia A. Cinco capas; puertos con firmas derivadas de las clases reales `Models/*`, solo métodos que consume cada servicio; doble con `satisfies`, sin `as unknown as`; casos de uso delgados por rebanada; vistas de lectura para romper `cita`↔`servicio`; `ErrorAplicacion` en `application` + mapa a `ApiError`, envelope sin cambio; `src/config/env.ts` fachada; guard de dependencias + ESLint; diez cortes reversibles; reversión restaura tipos/borra archivos nuevos, sin SQL, credenciales ni rutas. Amenazas: N/A (sin cambio de enrutamiento, shell, subprocesos, automatización VCS/PR, clasificación de ejecutables, integración de procesos; `route.ts` byte-estables). Supabase compartido sin SQL/credenciales, dobles; mitigaciones de riesgo del diseño verificadas.

---

## 2. Diez cortes reversibles y commits

Estrategia de entrega `stacked-to-main`, PR encadenados (`ask-on-risk` resuelta por el propietario; `Decision needed before apply: Yes`, `Chained PRs recommended: Yes`, `400-line budget risk: High`, límite 400 líneas por corte, cortes 6 y 7 vigilados). **Diez commits locales encadenados** en `D:\Edit\taller-adrian-mvc\app`, **ninguno pusheado**. Conteos de líneas autoras (`additions + deletions`) según hechos de estado final del orquestador; recordemos que los artefactos OpenSpec no se versionan.

| Corte | Commit | Líneas | Contenido |
|-------|--------|--------|-----------|
| 0 | `f12bf95` | 266 | Cimientos AM-04/AM-06: cinco alias en `tsconfig.json` antes de `@/lib/*`; `no-restricted-imports` en `config/eslintrc.json`; `dependencias-capas.test.ts` (RED `Cannot find module './scan-dependencias'`); borrador ADR; sin código de ejecución. Verificación delta-verde (`tsc` 0; `test:api` 23 preexistentes + verde no disminuye; `lint` 952 preexistentes; nada nuevo). |
| 1 | `78f0db3` | 385 | `cliente`: `ClientePort`, `SupabaseClienteRepository`, `ListarClientes`, `CrearCliente`/…, `ClienteService` tipado, `as unknown as` retirado; `clientes.route` 11/11; contrato 9/9. |
| 2 | `2300708` | 524 | `auth`/`usuario`: `AutenticacionPort`, `GestionCuentasPort`, `RevocacionSesionesPort`, `CrearCuentaCompensada`, `SupabaseAuthAdapter`, cuatro controladores tipados; 400/401/409 byte-estables; snapshot `auth-wire-snapshot` 4/4; **124 líneas sobre el objetivo de 400, registrado**. |
| 3 | `ad8844a` | 398 | `vehiculo`: `VehiculoRepositoryPort`, `AlmacenamientoFotosPort`, `BuscarVehiculos`, `SupabaseVehiculoAdapter`, `SupabaseVehiculoFotosAdapter`, `VehiculoService` tipado; `vehiculo-wire-snapshot` 2/2. |
| 4 | `f2549f8` | 395 | `horario-bloqueado`: `HorarioBloqueadoRepositoryPort`, `LecturaBloqueosPort`, `ConsultarBloqueos`, `SupabaseHorarioBloqueadoRepository`, `HorarioBloqueadoService` tipado; `horario-bloqueado-wire-snapshot` 4/4. |
| 5 | `2bde56b` | 398 | `repuesto` + `inventario`: `RepuestoRepositoryPort`, `InventarioRepositoryPort`, `ConsultarStock`, adaptadores, vistas para `servicio`, ambos servicios tipados; `inventario-wire-snapshot` 2/2. |
| 6 | `96d0256` | 399 | `cita`: `CitaRepositoryPort` (14 ops), vistas `Lectura*`, `OrdenServicioPort`, 4 casos de uso, 4 adaptadores, 4 params tipados; 28 `as unknown as` retirados; `cita-wire-snapshot` 5/5. |
| 7 | `d4f89d2` | 394 | `servicio`: `ServicioRepositoryPort`, vistas derivadas/reutilizadas, 4 casos de uso, adaptador, 5 params tipados; `servicio-wire-snapshot` 5/5; `tiempo_trabajo: 0`. |
| 8 | `8bfe43f` | 258 | `comentario`: `ComentarioRepositoryPort`, `LecturaCitasAtendidasPort`, `LecturaClientesPort`, 3 casos de uso, adaptador, `ComentarioService` tipado; `comentario-wire-snapshot` 4/4; `comentario-boundary`. |
| 9 | `c7bc5cc` | 396 | Cierre AM-01/02/03/07/10: `ErrorAplicacion`, `toApiError`, fachadas `controllers/`+`middleware/`, `src/config/env.ts`, `closure-boundaries` (50 rutas; `route.ts` intactos), ADR 002, `config/README.md`, `openspec/specs/README.md`. |

- Reversión por corte documentada (`apply-progress.md`, `tasks.md`, `design.md`): restaurar constructores concretos/tipos previos, restaurar importaciones, borrar archivos nuevos de la rebanada y sus pruebas, revertir `tsconfig`/ESLint (corte 0), revertir fachadas + `env.ts` + ADR 002 y README (corte 9); `cita`/`servicio` revertir juntos si es necesario; sin tocar SQL, RLS, credenciales, `route.ts`, casos ajenos ni otros dominios.
- Presupuesto 400: cortes bajo límite salvo **corte 2 = 524** registrado; `git diff --no-index` normalizado `23 IDs` diff 0 por corte histórico; ningún `route.ts` movido.
- **Estado del árbol tras corte 9** (hecho final registrado): árbol limpio salvo `openspec/changes/` sin versionar; `src/config/env.ts` y ADR 002 presentes.

---

## 3. Remediación autorizada posterior a los diez cortes

### Por qué ocurrió

Al lanzar la puerta nativa de archivo, el dispatcher bloqueaba porque `npm run test:api` tenía **23 fallos preexistentes** (base heredada de `main`, no introducidos por el cambio; "delta-verde" sin fallos nuevos no bastaba para la puerta nativa). El **propietario autorizó explícitamente ampliar el alcance** para corregir esos 23 fallos heredados de `test:api` y abrir la puerta nativa de archivo. La remediación es **separada** de los diez cortes ya commiteados.

### Qué se cambió (UNCOMMITTED al momento del archivo)

- **22 correcciones solo de pruebas** (no se relaja ninguna regla de validación del servidor; no se toca comportamiento API congelado):
  - `tests/Feature/api/bootstrap-admin.route.test.ts`
  - `tests/Feature/api/register.route.test.ts`
  - `tests/Unit/services/cita.service.test.ts`
  - `tests/Unit/validations/reglas-consistencia.test.ts`
  - `tests/Unit/validations/repuesto.validation.test.ts`
- **UN cambio permitido de un carácter en fuente**: `Views/js/admin.js:25`, se quita el guion del respaldo de `PLACA`; la expresión regular del navegador queda alineada con la regla del servidor. Es código de navegador, no API; no cambia comportamiento de API congelado.
- **Diff**: 6 archivos, **164 inserciones / 98 eliminaciones (262 líneas cambiadas)**. 50 `route.ts` no movidos; comportamiento API congelado sin cambios. No se añaden coerces (`as unknown as`); no se versiona ni commitea esta remediación (no hay commit para ella).
- **`npm run test:api`: 801 passed / 801 total, exit 0** (`Test Files 77 passed (77)`, `Tests 801 passed (801)`; antes `23 failed`).

### Detalle de las correcciones (según `verify-report.md`)

- **Nombres y registro** (`register.route.test.ts`, `bootstrap-admin.route.test.ts`): nombres con guion, apóstrofo o iniciales reemplazados por nombres que cumplen la regla atómica vigente (`nombres` y `apellidos` de 3 a 12 letras). `María De La Cruz` no es válida bajo la división atómica actual; se usa `Ana María Pérez` como caso de tres palabras. No se relaja ninguna regla del servidor. La nota previa sobre fixtures de nombre queda actualizada: `test:api` ya no muestra fallos de registro/bootstrap.
- **Mock de duplicados** (`register.route.test.ts`): el mock se dirige a `@/lib/services/cliente.service`, el módulo realmente importado por el controlador; el mock anterior del barril `@/lib/services` no interceptaba la consulta de duplicados y producía 500 en lugar de 201/409.
- **Citas** (`tests/Unit/services/cita.service.test.ts`): la expectativa incorpora `confirmada_en`; el servicio resuelve la regla de confirmación antes de persistir; la fecha del reloj congelado es determinista.
- **Consistencia de reglas** (`tests/Unit/validations/reglas-consistencia.test.ts`): deja de analizar solo literales `var X = /…/`; lee las instancias reales que publica `Views/js/reglas.js`, incluidas las construidas con `new RegExp(...)`. Compara `NOMBRES_REGEX` y `APELLIDOS_REGEX`, no el alias heredado `NOMBRE_REGEX`, y actualiza selectores `nombres`/`apellidos`. Se excluye como código muerto un respaldo heredado sin uso en `admin.js`; la forma de la clase de vocales acentuadas se normaliza solo en la comparación, sin tocar las reglas. El cambio de fuente único en `admin.js:25` no altera esas reglas.
- **Repuesto** (`tests/Unit/validations/repuesto.validation.test.ts`): fixture ajustado a `stock_minimo: 5`; el caso del cero reformulado como rechazo; techos a los valores reales `99_999` y `15`.

### Naturaleza de la remediación (honestidad)

- No es RED/TDD nuevo de producción; no se manufactura un registro TDD perfecto; no se oculta ninguna desviación anterior.
- No se reescribe evidencia histórica: `apply-progress.md` conserva sus notas históricas (corte 9 con 23 preexistentes antes de remediación; nota del corte 0/1; línea de "no se emitieron commits" en la fase de remediación) y se le **añade** la sección `Remediación de los 23 fallos preexistentes de test:api`.
- Verificación posterior (`verify-report.md`, persistido, regenerado tras la remediación; esa fase es solo lectura de fuente y pruebas, no corrige nada, no modifica fuente ni pruebas): `npm run test:api` 801/801 exit 0; `npx tsc --noEmit` 0; `npm run build` 0; `npm test` 15/53/68 sin cambio; `npm run lint` 951/0 sin cambio; sin errores nuevos en archivos tocados; `sdd-verify-validate valid=true verdict=pass`; `evidence_revision=sha256:881f76f1b4afca95f4700bb42d89ca5060038237a29cf81b3c4c3096b2c081c5`.

---

## 4. Evidencia de verificación final

Fuente de mayor rango: `gentle-ai.verify-result/v1` en `verify-report.md`, **`verdict: pass`**, `blockers: 0`, `critical_findings: 0`, `requirements: 10/10`, `scenarios: 10/10`, `test_command: npm run test:api`, `test_exit_code: 0`, `build_command: npm run build`, `build_exit_code: 0`; `sdd-verify-validate` reejecutado en esta fase: `valid=true`, `verdict=pass`, `evidence_revision=sha256:881f76f1b4afca95f4700bb42d89ca5060038237a29cf81b3c4c3096b2c081c5`. Hechos de estado final del orquestador corroboran. Modo **Strict TDD** (`STRICT TDD MODE IS ACTIVE`, runner `npm run test:api`).

### Comandos finales (baselines finales; ninguna línea base se edita para parecer verde)

| Comando | Resultado | Notas |
|---------|-----------|-------|
| `npx tsc --noEmit` | **exit 0**; sin salida | `test_exit_code` no aplica; sin errores nuevos. raw sha256 `86bec290d0e588a2bd4ff1ee2dc89a482bd36b8bfa52453018d1475e306f13ce`. |
| `npm run test:api` | **801 passed / 801 total; exit 0**; `Test Files 77 passed (77)`; `Tests 801 passed (801)` | `test_output_hash=sha256:0bfc1253951b75803ab996087b3c34eb167f63fd2d19336131669d538c151675`. Antes de remediación: 23 failed. |
| `npm run build` | **exit 0**; `✓ Compiled successfully`; `✓ Generating static pages (10/10)` | `build_output_hash=sha256:b9285e8d3f334d35d259b825fd03862bf1bc163686d0606713fdb7cf24643d2f`; 50 `route.ts` no movidos. |
| `npm test` (Views) | **15 failed / 53 passed / 68 total; exit 1**; `4 failed | 5 passed (9)` archivos | **Preexistente, paridad exacta de base; no hay fallos nuevos; no cuenta contra `test_exit_code`**; `tests/Views/**`. raw sha256 `09da6f361d4238fad78c912d1346ca04d834aede6674f479eeeb3878493b13e0`. Suite separada de `test:api`. |
| `npm run lint` | **951 errors / 0 warnings; exit 1** | **Preexistente, paridad exacta de base; no hay errores nuevos; no cuenta contra `test_exit_code`**; sin errores nuevos en archivos tocados; `lint 951` es la base medida (no 952 en esta ejecución). raw sha256 `b2ca2474952f88ca007c52e3c37b6d001d04ebf46c54f50050afcff4a881ffd5`. |
| Coverage | No disponible | No hay herramienta de cobertura configurada; no se ejecutó `--coverage`; no se marca fallo. |

### Hashes `sha256` (hex minúscula; salida combinada `stdout`+`stderr` en bruto, sin normalización)

- `evidence_revision`: `sha256:881f76f1b4afca95f4700bb42d89ca5060038237a29cf81b3c4c3096b2c081c5` (manifiesto canónico temporal, claves ordenadas, `\n` final; incluye `schema`, change, modo, `requirements=10/10`, `scenarios=10/10`, comandos, exit codes, digests raw test/build/tipo/paquetes/lint, `spec_sha256`, `tasks_sha256`, `apply_progress_sha256`, `tasks=54/54`, `route_ts=50/50 unmoved`, `frozen_api_behavior=unchanged`, `remediation=22 test-only corrections; one source character in Views/js/admin.js:25`, `critical=0`, `warnings_retained=true`, `suggestions_retained=true`).
- `test_output_hash`: `sha256:0bfc1253951b75803ab996087b3c34eb167f63fd2d19336131669d538c151675`
- `build_output_hash`: `sha256:b9285e8d3f334d35d259b825fd03862bf1bc163686d0606713fdb7cf24643d2f`
- raw `npx tsc --noEmit`: `sha256:86bec290d0e588a2bd4ff1ee2dc89a482bd36b8bfa52453018d1475e306f13ce`
- raw `npm test`: `sha256:09da6f361d4238fad78c912d1346ca04d834aede6674f479eeeb3878493b13e0`
- raw `npm run lint`: `sha256:b2ca2474952f88ca007c52e3c37b6d001d04ebf46c54f50050afcff4a881ffd5`
- `spec_sha256=a6ae43246c440572899421a4f5fb5d3e28c895cf1cae98236777c6635cded0c8`
- `tasks_sha256=e582372c911a76c637f15026c290afdd47faba290f3a96621a41e43e44ebf389`
- `apply_progress_sha256=49df7b3168dbb8bbe2a02641d098a4cadbabe8d05a2102fe0f1959df3ef5447c`
- `test_files=77/77`, `tests_api=801/801`, `tasks=54/54`, `requirements=10/10`, `scenarios=10/10`, `route_ts=50/50 unmoved`, `critical=0`, `blockers=0`.

### Completitud

Tareas `0.1`–`0.4`, `1.1`–`1.5`, …, `9.1`–`9.6` todas `[x]` (**54/54**, `unchecked=0`); tareas no solo marcadas: artefactos, pruebas y salidas runtime citadas; **evidencia TDD 54 filas** + sección de remediación en `apply-progress.md`. `npm test` no disminuye verde; `npm test` total no incluye `test:api`. `gentle-ai sdd-status` reejecutado en esta fase: `store: openspec`, `next: archive`, `apply: all_done`, `verify: all_done`, `archive: ready`, `tasks: 54/54 complete`.

### Ciclo TDD estricto (resumen honesto)

- **RED estructural**: `Cannot find package ...` / `Cannot find module ...` por módulo/artefacto ausente antes de implementar (p. ej. `@/application/use-cases/listar-clientes`, `@/application/use-cases/crear-cuenta-compensada`, `@/application/use-cases/buscar-vehiculos`, `@/application/use-cases/consultar-bloqueos`, `@/application/use-cases/consultar-stock`, `@/application/use-cases/agenda-citas`, `@/application/use-cases/ordenes-servicio`, `@/application/use-cases/publicar-comentario`, `@/application/errors/error-aplicacion`, `@/config/env`, `./scan-dependencias`, frontera `@/domain/ports/comentario`, artefactos ADR/README, 50 rutas/`route.ts`, `route.ts` byte-estables).
- **GREEN**: pruebas citadas pasan; `tsc` 0; `test:api` 801/801; `build` 0; `npm test` y `lint` baseline no bloquean; `scanLayers=[]`.
- **Triangulación**: `satisfies`, paridad adaptador/doble, casos 2+, byte-exact snapshots; `➖ Single` cuando un solo escenario; sin tautologías; sin ghost loops; sin assertions sin producción; comparaciones concretas byte-exactas; `toEqual([])` con contraparte no vacía; la remediación no reduce cobertura ni añade aserciones triviales.
- **Assertion quality**: 0 CRITICAL; hallazgos menores preexistentes no atribuibles conservados (ver advertencias retenidas).
- **Safety net**: bases registradas por rebanada; `N/A (archivo nuevo)`; preexistente `cita.service` reconocido históricamente; ahora `test:api` 801/801.
- **Capas de prueba**: Unit (`tests/Unit/**`, `ports`, `arquitectura`, `config`, `services`, `validations`) + Integración HTTP (`tests/Feature/api/**`, `tests/Feature/auth/**`, snapshots) + aprobación documental; E2E 0. **801 api / 68 views**, 77 + 9 archivos. No se toca `records`, logs ni datos de prueba; no se edita `tasks.md`/`verify-report.md` por esta fase.

---

## 5. Desviaciones TDD honestas (registradas, no reescritas)

Se conserva el historial; no se manufactura un registro TDD perfecto.

- **Corte 6, tarea 6.5**: `tests/Feature/api/cita-wire-snapshot.test.ts` escrito **después** de la implementación, no pre-RED; `RED` marcado `FALLÓ`; `GREEN` 5/5; `tsc`/`build`/`test:api`/`npm test`, `lint` vuelve a base; diff IDs 0. Verificación actual sigue `test:api` 801/801. Además: `OrdenServicioPort extends LecturaServiciosPort` cuarto parámetro; `LecturaBloqueosPort` reexportado; dobles heredados usan alias de puerto + filas completas en vez de `satisfies` completo; `cancelarVencidas` byte-exacto; idempotencia de confirmación.
- **Corte 8, tarea 8.4**: retiro de `as unknown as` **no puede tener RED** porque la rebanada ya tenía 0 coerces; verificado por ausencia + `tsc` exit 0; `RED` `FALLÓ`; sin prueba nueva; `n/a`.
- **Corte 8, tarea 8.5**: cuatro envolturas capturadas como **aprobación antes de refactor** y ya pasaban; no hubo RED de código ausente; `RED` `FALLÓ`; `GREEN` 4/4; +11 nuevas; diff 0. (8.3 sí tuvo RED estructural `comentario-boundary`.) La desviación corte 6 permanece.
- **Corte 7**: expectativa `tiempo_trabajo: 0` **ajustada antes del refactor** (primer rojo fue la envoltura de creación sin `tiempo_trabajo: 0`, expectativa ajustada y aprobada 5/5 antes de tipar el servicio; `RED` ajustado). `LecturaCitasPort` Pick; inventario `Pick`; reutilización `LecturaRepuestosPort`/`LecturaVehiculosPort`; aliases locales vs `satisfies` completo por presupuesto 400; aritmética en servicio.
- **Corte 9**: `9.1` RED por ausencia de artefactos de cierre; `9.2` aprobación, paridad ya verde, sin RED nuevo; `9.3` RED `Cannot find package '@/application/errors/error-aplicacion'`; `9.4` RED `Cannot find package '@/config/env'`; `9.5` RED por módulos ausentes y luego `to contain '001-use-mvc.md'` en ADR incompleto; `9.6` verificación sin prueba nueva. Un fallo intermedio del verde del ADR (`to contain '001-use-mvc.md'`) se **corrigió en el artefacto, no en la prueba**. Objetivo ES5: `forEach` en vez de iteración `Map`; `Promise<ClienteRow[]>`; forwarding de un solo argumento cuando `scope` undefined; sin `as unknown as`. Las desviaciones heredadas de cortes 6 y 8 permanecen registradas y no se reescribieron.
- **Otras desviaciones registradas no reescritas**: `Pick`/aliases derivados; `LecturaCitasAtendidasPort` derivado; `LecturaClientesPort` `Pick<ClientePort,"obtenerPorId">`; `contar()` en puerto; `OrdenServicioPort`; local aliases para 400; `forEach`; `satisfies` vs alias local; `➖ Single`; `N/A`; `FALLÓ` explícitos; cortes 0.4/1.5/2.5/3.5/4.5/5.4/7.5/9.6 verificación sin prueba nueva; `0.4`,`1.5`,`2.5`,`3.5`,`4.5`,`5.4`,`7.5`,`9.6` `Sin prueba nueva`.
- **Corte 0**: verificación delta-verde adoptada por decisión del propietario; `test:api` y `lint` ya fallaban en `main` (23 + 952); `tsc` 0; ningún fallo nuevo; no se reparan fallos preexistentes durante TDD.
- **Remediación posterior autorizada**: 22 correcciones solo de pruebas + un carácter en `Views/js/admin.js:25`; no es RED/TDD nuevo de producción; no oculta desviaciones; `test:api` pasa a 801/801; `npm test` y `lint` siguen baseline. (Un remanente `as unknown as` en `tests/Unit/services/recibo-pdf.service.test.ts` está fuera de rebanadas y no cambia función; la remediación no añade coerces.)

---

## 6. Advertencias retenidas (`WARNING` no bloqueantes; no se corrigen aquí)

No hay `CRITICAL`. Se conservan explícitamente; se atribuyen a su fuente y momento; no se reescribe evidencia histórica. Conteo en `verify-report.md`: `CRITICAL 0`, `WARNING 7`, `SUGGESTION 6`, `blockers 0`. Los hechos finales del orquestador resumen: AM-10 stale base counts (952→951), ADR 001 still marked `Estado: Aceptado` though ADR 002 declares supersession, task 9.6 still says "66 pruebas", apply-progress historical note; SUGGESTIONs retained (`estado`/`rango` privilege leaks OUT OF SCOPE and unfixed; docs sync; separate baseline cleanup).

1. **`npm test` (Views) rojo con paridad exacta de base**: `tests/Views/**`, `15 failed / 53 passed / 68 total`, exit 1, preexistentes; no hay fallos nuevos; no cuenta contra `test_exit_code`. La nota previa que citaba `npm test` cambiado queda actualizada.
2. **`npm run lint` rojo con paridad exacta de base**: `951 problems (951 errors, 0 warnings)`, exit 1, preexistentes; no hay errores nuevos; `lint 951` es la base medida, **no `952`** en esta ejecución. (AM-10 stale base counts 952→951; la nota previa sobre `951 already`/`952` se actualiza.)
3. **AM-10 stale base counts** en `specs/arquitectura-modular/spec.md` recuperada: todavía dice base `952` errores de `npm run lint` preexistentes en `main`, `23` fallos de `test:api`, y no incorpora explícitamente "delta-verde"; la paridad medida ahora es `npm test` 15/53, `lint` 951, `test:api` 801/801. **No se edita la spec; sincronización documental pendiente.**
4. **`tasks.md` corte 9.6** dice "66 pruebas y cero importaciones prohibidas" mientras la suite total actual es `801/801`; la "66" no es total; `npm test` Views `68` es suite separada. **No se edita `tasks.md`.**
5. **`apply-progress.md` conserva evidencia histórica**: corte 9 con `23` preexistentes antes de remediación; no lista explícitamente los `23` IDs normalizados en la sección histórica; la sección `Remediación de los 23 fallos preexistentes de test:api` registra los `23` corregidos; esta verificación ejecuta `801/801`. No bloquea; evidencia histórica no se reescribe. (Nota interna de remediación "No se emitieron commits…" se refiere a esa fase; los diez cortes sí tienen commits locales y la remediación está UNCOMMITTED.)
6. **ADR 001** no cambia `Estado: Aceptado`; la superación se declara en **ADR 002**. No contradice, pero la doc no marca `Superado`. ADR 001 no se modifica.
7. **Assertion quality menor preexistente**, no atribuible a regresión nueva: `.toBeDefined()` type-only combinado en `servicio.service.test.ts` `registrarConsumo`; `franjas-tiempo-real` `mock.results[0].value`; `as unknown as` en `tests/Unit/services/recibo-pdf.service.test.ts`; `as unknown as` removido per slice pero no globalmente. `0 CRITICAL`.
8. **`as unknown as` remanentes**: 8 en árbol rastreado (2 `Controllers/*-pdf`, 5 `recibo-pdf.service.test.ts`, 1 texto ADR 002); retirado por rebanada, no globalmente; sin cambio funcional.
9. **Proposal/design checkboxes**: `proposal.md` "Criterios de éxito" y `design.md` "Pregunta abierta" quedan sin marcar como se autoraron; la compliance se registra en `verify-report.md` (AM-01–AM-10 `COMPLIANT`) y la confirmación del propietario está registrada (ADR 002, PR encadenados, archivo aprobado). La fuente de completitud es `tasks.md` (54/54), no `proposal.md`. No se editan.

---

## 7. Sugerencias retenidas (`SUGGESTION` no bloqueantes; NO ejecutadas)

1. **Sincronizar AM-10** con criterio actual (`test:api` 801/801, `npm test` 15/53 baseline, `lint` 951 baseline, delta-verde/no fallos nuevos) y aclarar política para `npm test`/lint rojos preexistentes. No se modifica spec en esta fase. **Sincronización documental pendiente.**
2. **Aclarar "66" vs `801/801`** en `tasks.md` corte 9.6; "66" no es total. **Docs sync.**
3. **Marcar `ADR 001` `Superado por ADR 002`** si se mantiene índice de ADRs.
4. **Reducir `WARNING`s de assertion quality preexistentes.**
5. **Corregir separadamente `estado`/`rango`** (fuera de alcance); `npm test` y `lint` rojos de baseline pueden tratarse como trabajo separado si se quiere verde total, no por este cambio. **Separate baseline cleanup.**
6. **Registrar lista explícita histórica de los `23` IDs normalizados** si se quiere auditar la remediación, aunque no sea necesario para la puerta actual.
7. (Retenido en contexto) `npm test` y `npm run lint` permanecen rojos con paridad de base explícita; no se cuenta contra `test_exit_code`; no se reparan en este cambio.

---

## 8. Fuera de alcance (no tocado)

- `estado`/`rango`: fugas de privilegio `SUGGESTION`, **OUT OF SCOPE y sin corregir**; el contrato sigue intacto; no se añaden reglas nuevas.
- `npm test` (Views) preexistentes (`15 failed / 53 passed / 68`) y `npm run lint` preexistentes (`951 errors / 0 warnings`): no se reparan; **separate baseline cleanup** si se desea verde total; no se edita ninguna línea base para parecer verde.
- **SQL, RLS, credenciales, migraciones, `supabase`, servicios en vivo, base de datos**: no se toca; no se rewirean repositorios; no se renombran variables de entorno ni valores; `satisfies` no accede a BD; dobles usados.
- **Despliegue / push / PR remoto**: no.
- **API congelada**: no se cambian 50 URL, métodos, códigos, envolturas; `route.ts` no se mueven; `ApiError` intacto; `toJSON` sin cambios; `src/app/api` intacto.
- **Arquitectura**: no se mueve raíz; no se rebasea `@/`; no se mueven `package.json`/herramientas; no se crea `openspec/config.yaml`; **estrategia B diferida**; no se crean entidades nuevas ni se extraen servicios; no se añaden casos de uso ajenos; no se importa Supabase/Next en `domain`/`application`.
- **ADR 001**: no se modifica; superación declarada solo en ADR 002.
- **Artefactos previos**: no se edita `verify-report.md`, `apply-progress.md`, `tasks.md`, `proposal.md`, `design.md`, ni la spec delta; no se reescribe evidencia histórica; no se fabrica TDD perfecto.
- **Ámbito de directorios**: solo se toca `D:\Edit\taller-adrian-mvc\app`; **`D:\Edit\taller-adrian` y `D:\Edit\respaldo` intactos**; original y respaldo solo leídos para verificación.
- **Remediación**: no es despliegue; no modifica comportamiento API; no reescribe líneas base; UNCOMMITTED.
- **Engram**: modo `openspec`; sin `mem_save` adicional; sin `mem_session_summary` (subagente).

---

## 9. Puertas de archivo verificadas

- **Native Review Receipt Gate**: status estructurado requerido y obtenido (`gentle-ai sdd-status`, `schemaName gentle-ai.sdd-status`, `store: openspec`, `actionContext.mode: repo-local`, **no `workspace-planning`**; `allowedEditRoots=["D:\\Edit\\taller-adrian-mvc\\app"]`, escritura dentro de raíz). **`reviewGate` estructuralmente AUSENTE** (no poblado): `reviewPolicy`, `reviewLedger`, `reviewReceipt`, `reviewBundle`, `reviewContext`, `reviewState` vacíos; ningún artefacto de revisión descubierto para este candidato; **ninguna revisión iniciada**; `reviewOffer` vacío; kill switch no inventado; no se leen topics `review/{transaction,ledger,receipt,gate-context}`; no se manufactura `allow`; **archive procede bajo política ordinaria del repositorio**; su ausencia no es defecto ni motivo para exigir receipt. No hay `result` distinto de `allow` porque no hay `reviewGate`.
- **`nextRecommended`**: `archive`; `dependencies.archive: ready`; `blockedReasons: []`; `apply: all_done`; `verify: all_done`; **runtime attempt ledger `state: complete`**. `dependencies.archive: ready` significa proceder, no investigar ausencia de puerta.
- **Task Completion Gate**: `tasks.md` inspeccionado antes de sincronizar/mover; **0 `- [ ]`, 54 `- [x]`**; `unchecked=0`, `checked=54`. No hay reconciliación de checkboxes stale porque no hay tareas incompletas; no se requiere autorización de reconciliación; `sdd-apply` marcó completitud; `sdd-archive` no posee completitud normal. `apply-progress.md`/`verify-report.md` respaldan que las tareas no están solo marcadas.
- **Strict-vs-OpenSpec policy**: `verdict: pass`; sin `CRITICAL` en `verify-report`; sin bloqueadores; sin artefactos faltantes (proposal/spec/design/tasks/verify presentes + `apply-progress` + `exploration`); no se necesita `intentional partial archive`; no se requiere registro `intentional-with-warnings`; `WARNING`/`SUGGESTION` no bloqueantes se conservan y se registran. **No se acepta override para `CRITICAL` porque no hay `CRITICAL`.**
- **CRITICAL**: `critical_findings: 0`, `blockers: 0`. **NUNCA se archiva con `CRITICAL`.**
- **Action Context Guard**: `actionContext.mode: repo-local` (no `workspace-planning`); no se mueven cambios a archivos repo-locales de workspace; no se editan repos enlazados; escritura confinada a `allowedEditRoots`.
- **`rules.archive`**: no existe `openspec/config.yaml`; no hay `rules.archive` que aplicar.
- **Owner approval**: el propietario aprobó el archivo y amplió el alcance para remediar los 23 fallos `test:api`; preflight decidido (modo interactive, `openspec`, `stacked-to-main`, 400, sin push/PR/deploy); no se re-pregunta.
- **ADR `openspec/`**: ADR 002 creado en corte 9; `openspec/changes/**` no versionado.

---

## 10. Operación de archivo realizada (contrato mecánico)

- Esta invocación acotada **solo escribe** `openspec/changes/monolito-modular-repositorio/archive-report.md`. **No se commitea, no se pushea, no se abre PR, no se despliega; no se modifica fuente ni pruebas; no se tocan otros archivos.**
- **Sincronización de specs (Step 2)**: no se ejecuta en este alcance. Delta `ADDED Requirements` `AM-01`–`AM-10` queda pendiente de sincronización al main spec `openspec/specs/arquitectura-modular/spec.md` (hoy `openspec/specs/` solo tiene `README.md`; no se crea). No se altera ningún requisito; no se borra nada; no se sincronizan antes de mover porque no se mueve. Ver advertencia AM-10 / sugerencia docs sync.
- **Movimiento a archivo (Step 3)**: no se ejecuta en este alcance. La carpeta `openspec/changes/monolito-modular-repositorio/` **no se mueve** a `openspec/changes/archive/YYYY-MM-DD-...`. `openspec/changes/archive/` no se toca; no se modifica audit trail; no se borra nada.
- **Contrato mecánico de copia**: no hay copia ni movimiento en esta invocación, por lo que **no se usa Read→Write para reproducir contenido**; el artefacto nuevo `archive-report.md` se escribe directamente (es aditivo, no copia de byte de artefactos existentes); no hay `cp -R`/`mv`/`git mv`. **No se ejecuta `diff -r`** porque no hay source/destination de copia/movimiento que comparar; no aplica la lectura de verificación `diff -r`. La regla "sin `diff -r`, FALLA" aplica a copias/movimientos no realizados; no se simula evidencia. Si el orquestador requiere el `diff -r` verbatim, corresponde al paso mecánico de sync+move que este alcance excluye. Sin acceso a shell mecánico no se bloquearía por `shell access required...` porque no se intenta copia fallback; aquí sí hay shell pero no se usa para mover.
- **Verificación de archivo (Step 4)**: no aplica sync/move en este alcance; se registra la verificación independiente realmente ejecutada: `gentle-ai sdd-verify-validate` (`valid=true`, `verdict=pass`, `evidence_revision=sha256:881f76f1...`); `gentle-ai sdd-status` reejecutado (`archive: ready`, `next: archive`, `blockedReasons=[]`, `reviewGate` ausente, `tasks 54/54`); inspección de `tasks.md` (54/54); `CRITICAL 0`. Checklist del skill reportado como N/A-por-alcance salvo los puntos anteriores. `diff -r` verbatim no incluido porque no se copió/movió nada.
- **Persistencia (Step 5)**: `artifact: archive-report`, `topic_key: sdd/monolito-modular-repositorio/archive-report`, `type: architecture`, modo `openspec`: archivo escrito; no `mem_save` adicional.

---

## 11. Jerarquía de autoridad final y contradicciones

Rango aplicado (mayor → menor):

1. **Native review authority**: `reviewGate` ausente; nada que rankear; sin terminal receipt; sin post-apply gate context de revisión. (En este alcance, sin revisión nativa.)
2. **Persisted tasks artifact**: `tasks.md` 54/54 `[x]`; completitud.
3. **Explicit final-state facts del prompt de lanzamiento**: diez commits; remediación autorizada UNCOMMITTED; diff 6/164/98; baselines finales 801/801, `tsc` 0, `build` 0, `npm test` 15/53/68, `lint` 951/0; `sdd-verify-validate valid=true verdict=pass evidence sha256:881f76f1...`; dispatcher `nextRecommended: archive`, `blockedReasons` empty, `archive: ready`, `state: complete`; desviaciones TDD honestas; advertencias retenidas; fuera de alcance; sin push/PR/deploy. **Outrank snapshots.**
4. **`verify-report` / `apply-progress`**: snapshots históricos; válidos como historia, nunca como estado final.

### Afirmaciones obsoletas en snapshots (registradas; no se echoan como estado actual)

- `apply-progress.md` corte 0/1/…/9 muestran `23 failed` preexistentes y `npm test`/`lint` rojos con delta-verde; `apply-progress` remediación dice "801/801 verde"; **estado final `test:api` 801/801 exit 0, `lint` 951, `npm test` 15/53**. No se reescribe.
- `apply-progress` corte 9 snapshot dice `23` preexistentes **antes** de remediación y la nota de remediación no lista `23` IDs; la remediación autorizada corrige los `23`; **`verify-report` final `test_exit_code=0` `801/801`**. Evidencia histórica no se reescribe.
- `tasks.md` `0.4` registra base histórica `test:api` `690/713`→`23` preexistentes, `lint` `952`; `9.6` dice `66 pruebas`; `tasks.md` `0.4`/`9.6` no se editan; **estado final medido `801/801`, `lint 951`, `npm test` 15/53; `66` no es total**.
- `AM-10` en spec dice `952` + `23` + sin "delta-verde"; **stale; no se edita; suggestion docs sync**.
- `ADR 001` `Estado: Aceptado`; **superado por ADR 002**; no contradictorio; no se edita ADR 001.
- `apply-progress` remediación línea final "No se emitieron commits, push, PR ni despliegues" vs líneas de cadena de diez commits + hechos del orquestador: la primera se refiere a **esa fase de remediación no commitear**; los diez cortes sí tienen commits locales; remediación UNCOMMITTED; **sin push/PR/deploy**.
- `proposal.md`/`design.md` checkboxes sin marcar vs compliance `AM-01`–`AM-10` + propietario confirmado; **fuente de completitud `tasks.md`**; no se edita.
- `verify-report` dice que esa fase es solo lectura y no corrige; la remediación se aplicó en paso autorizado previo; verificación mide; **no es contradicción**.
- `apply-progress` "no se corrigió deuda preexistente" por corte vs remediación posterior autorizada que sí corrige 23 preexistentes; **cronología distinta; no se reescribe; no es contradicción**.
- Corte 6 histórico `23 IDs` + `cita.service` preexistente vs final `cita.service` remediado y `test:api` 801/801; **historia vs estado final; no se fusionan causas distintas**.

### Contradicciones no rankeables

No se encontró contradicción no rankeable. Toda discrepancia entre snapshots intermedios y el estado al cierre se resuelve por la jerarquía anterior y se registra arriba; no hay afirmación del prompt sin corroboración en fuente de mayor rango ni evidencia de repositorio contraria. No se resuelve silenciosamente en ninguna dirección; no se fusionan defectos distintos en una sola causa; una causa se registra como confirmada solo con evidencia, de lo contrario como no diagnosticada. (Nota: `npm test`/`lint` rojos son preexistentes con paridad exacta; su causa no se atribuye a este cambio.)

---

## 12. Artefactos del cambio y fuentes leídas

Change root: `D:\Edit\taller-adrian-mvc\app\openspec\changes\monolito-modular-repositorio`.

- `proposal.md` — intención, alcance incluido/excluido, capacidades (ninguna), enfoque, diez cortes + reversión, riesgos/mitigación, dependencias (confirmación propietario; sin `openspec/config.yaml`), criterios, `Proposal question round`, `Review Workload Forecast` (`Decision needed before apply: Yes`, `Chained PRs recommended: Yes`, `400-line budget risk: High`, 68–81 archivos, 2550–3210 líneas, 200–370/corte).
- `design.md` — estrategia A; árbol; cinco alias; decisiones; puertos/adaptadores; guard; cortes TDD; ciclo `cita`/`servicio`; errores; ADR 002; entrega; amenazas N/A; pregunta abierta (confirmada).
- `specs/arquitectura-modular/spec.md` — delta `ADDED Requirements` AM-01–AM-10 + escenarios.
- `tasks.md` — 54 tareas `[x]`, previsión, reversión por corte, decisiones del propietario; historial no editado.
- `apply-progress.md` — estado 54, evidencia TDD 54 filas, verificación por corte 0–9, unidad de trabajo, límites, entrega, `Remediación de los 23 fallos preexistentes de test:api`, `apply_progress_sha256`.
- `verify-report.md` — `gentle-ai.verify-result/v1`, `verdict: pass`, AM-01–AM-10 `COMPLIANT`, hashes, TDD estricto, `WARNING 7`, `SUGGESTION 6`, `CRITICAL 0`, `tasks 54/54`, remediación, `evidence_revision`, readiness `sdd-archive`.
- `exploration.md` — exploración previa (presente; no requerida).
- `openspec/decisions/001-use-mvc.md` — ADR 001 MVC + adaptadores `route.ts`; `Estado: Aceptado`; vigencia conservada por ADR 002; **no modificado**.
- `openspec/decisions/002-modular-monolith.md` — ADR 002 monolito modular; supera ADR 001 en corte 9; estrategia A; vigencia ADR 001; estrategia B diferida; checklist; `sdd-verify`.
- `openspec/specs/README.md`, `openspec/specs/`, `openspec/README.md`, `config/README.md` (referenciado/verificado; `config/README.md` actualizado por corte 9; **`openspec/specs/README.md` actualizado**; no `openspec/config.yaml`); `openspec/diagrams/architecture.md` referenciado.
- Skill cargada: `C:\Users\HP\.config\opencode\skills\sdd-archive\SKILL.md`; `C:\Users\HP\.config\opencode\skills\_shared\sdd-phase-common.md`; `C:\Users\HP\.config\opencode\skills\_shared\openspec-convention.md`.
- **Artefacto escrito por esta fase**: `openspec/changes/monolito-modular-repositorio/archive-report.md`. `topic_key: sdd/monolito-modular-repositorio/archive-report`; `type: architecture`.

### Fuentes originales / alcance de directorios

`D:\Edit\taller-adrian-mvc\app` única raíz modificada; `D:\Edit\taller-adrian` (original) y `D:\Edit\respaldo` (respaldo) **no tocados**; original y respaldo solo leídos para verificación; `taller-adrian-mvc` repo local `app/`.

---

## 13. Límites de entrega y afirmación explícita de no publicación

- **No push**: ningún `git push`; ningún remoto actualizado; los diez commits son **locales** en `D:\Edit\taller-adrian-mvc\app`; ningún commit creado por esta fase; **remediación UNCOMMITTED**.
- **No PR**: no se abre pull request (`branch-pr`/`chained-pr` no invocados; `stacked-to-main` es estrategia de entrega local; no push/PR); no se pidió PR.
- **No deploy**: no `npm run deploy`, no despliegue, no servicios en vivo, no Supabase live, no migraciones, no SQL, no RLS, no credenciales, no cambios de entorno.
- **No commit**: esta fase no commitea; no se commitea la remediación; no se crea tag; no se reescribe historial.
- **No source/test modified in this phase**: solo se escribe `archive-report.md`.
- Scope honored: solo `D:\Edit\taller-adrian-mvc\app`; `D:\Edit\taller-adrian`, `D:\Edit\respaldo`, `taller-adrian-mvc` fuera de esa raíz no tocados; sin push/PR/deploy.

---

## 14. Resultado del ciclo

**SDD Cycle Complete (alcance acotado).** El cambio `monolito-modular-repositorio` está implementado (diez cortes reversibles locales + remediación autorizada no commiteada), verificado (`verdict: pass`, `valid=true`, `801/801`, `tsc` 0, `build` 0, `AM-01`–`AM-10` `COMPLIANT`, `54/54`, `CRITICAL 0`, `WARNING`/`SUGGESTION` no bloqueantes conservados) y este `archive-report` cierra el registro. La sincronización de specs y el movimiento mecánico a `openspec/changes/archive/YYYY-MM-DD-monolito-modular-repositorio/` quedan **fuera de este alcance acotado** (solo se escribe este artefacto); nada se ha borrado ni modificado; audit trail intacto. **Sin push, sin PR, sin deploy, sin commit.**
