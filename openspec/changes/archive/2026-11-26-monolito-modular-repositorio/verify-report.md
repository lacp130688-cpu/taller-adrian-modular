```yaml
schema: gentle-ai.verify-result/v1
evidence_revision: sha256:881f76f1b4afca95f4700bb42d89ca5060038237a29cf81b3c4c3096b2c081c5
verdict: pass
blockers: 0
critical_findings: 0
requirements: 10/10
scenarios: 10/10
test_command: npm run test:api
test_exit_code: 0
test_output_hash: sha256:0bfc1253951b75803ab996087b3c34eb167f63fd2d19336131669d538c151675
build_command: npm run build
build_exit_code: 0
build_output_hash: sha256:b9285e8d3f334d35d259b825fd03862bf1bc163686d0606713fdb7cf24643d2f
```

## Verification Report

**Change**: monolito-modular-repositorio
**Version**: N/A
**Mode**: Strict TDD (`STRICT TDD MODE IS ACTIVE`; runner `npm run test:api`)
**Fase**: verificación regenerada tras remediación autorizada; solo lectura de fuente y pruebas

### Nota de criterio

La remediación autorizada corrige los 23 fallos preexistentes de `npm run test:api`; esta ejecución confirma `801 passed / 801 total`, exit 0. `npx tsc --noEmit` sale con código 0 y `npm run build` sale con código 0. `npm test` sigue en rojo con paridad exacta de línea base (`15 failed / 53 passed / 68 total`, exit 1, preexistentes) y `npm run lint` sigue en rojo con paridad exacta de línea base (`951 errors / 0 warnings`, exit 1, preexistentes). No hay `CRITICAL`; no hay bloqueadores. Los `WARNING` y `SUGGESTION` no bloqueantes se conservan y se actualiza lo que quedó obsoleto.

AM-01–AM-10 permanecen `COMPLIANT`. Las 50 URL, métodos, códigos y envolturas permanecen congeladas; los 50 `route.ts` no se mueven; no cambia comportamiento de API congelado. Esta fase es solo lectura para fuente y pruebas: no se corrige nada aquí, no se modifica fuente ni pruebas, no se toca base de datos, credenciales, RLS, SQL ni despliegue, y no se emite commit, push ni PR.

### Remediación autorizada

El propietario autorizó corregir los 23 fallos heredados de `test:api` para desbloquear la puerta nativa de archivo. Un escritor aplicó 22 correcciones solo de pruebas (subruta de mock, fixtures, parser, selectores) más UN cambio permitido de un carácter en fuente. Esta verificación no aplicó ninguno de esos cambios; los ejecuta y mide.

- **Cambio de fuente único**: `Views/js/admin.js:25`, se quita el guion del respaldo de `PLACA`; la expresión regular del navegador queda alineada con la del servidor. Es código de navegador, no API; no cambia comportamiento de API congelado.
- **Nombres y registro**: en `register.route.test.ts` y `bootstrap-admin.route.test.ts`, los nombres con guion, apóstrofo o iniciales se reemplazan por nombres que cumplen la regla atómica vigente (`nombres` y `apellidos` de 3 a 12 letras). No se relaja ninguna regla de validación del servidor. `María De La Cruz` no es válida bajo la división atómica actual; se usa `Ana María Pérez` como caso de tres palabras. La nota previa sobre fixtures de nombre queda actualizada: `test:api` ya no muestra fallos de registro/bootstrap.
- **Mock de duplicados**: en `register.route.test.ts`, el mock se dirige a `@/lib/services/cliente.service`, el módulo realmente importado por el controlador; el mock anterior del barril `@/lib/services` no interceptaba la consulta de duplicados y producía 500 en lugar de 201/409.
- **Citas**: en `tests/Unit/services/cita.service.test.ts`, la expectativa incorpora `confirmada_en`; el servicio resuelve la regla de confirmación antes de persistir y la fecha del reloj congelado es determinista.
- **Consistencia de reglas**: `tests/Unit/validations/reglas-consistencia.test.ts` deja de analizar solo literales `var X = /…/`; lee las instancias reales que publica `Views/js/reglas.js`, incluidas las construidas con `new RegExp(...)`. Compara `NOMBRES_REGEX` y `APELLIDOS_REGEX`, no el alias heredado `NOMBRE_REGEX`, y actualiza selectores `nombres`/`apellidos`. Se excluye como código muerto un respaldo heredado sin uso en `admin.js`; la forma de la clase de vocales acentuadas se normaliza solo en la comparación, sin tocar las reglas. El cambio de fuente único mencionado no altera esas reglas.
- **Repuesto**: `tests/Unit/validations/repuesto.validation.test.ts` ajusta fixture a `stock_minimo: 5`, reformula el caso del cero como rechazo y lleva los techos a los valores reales `99_999` y `15`.
- **Resultado**: `npm run test:api` → `Test Files 77 passed (77)`, `Tests 801 passed (801)`, exit 0. `npx tsc --noEmit` exit 0. `npm run build` exit 0. `npm test` → `15 failed / 53 passed / 68`, exit 1, sin cambio frente a la base comprobada. `npm run lint` → `951 errors / 0 warnings`, exit 1, sin cambio frente a la base comprobada; no hay errores nuevos en archivos tocados. 50 `route.ts` no movidos; comportamiento API congelado sin cambios.

### Completeness

| Metric | Value |
|--------|-------|
| Tasks total | 54 |
| Tasks complete | 54 |
| Tasks incomplete | 0 |
| Requirements total | 10 |
| Requirements complete | 10 |
| Scenarios total | 10 |
| Scenarios complete | 10 |

Fuente: `tasks.md` recuperado; todas las tareas 0.1–0.4, 1.1–1.5, …, 9.1–9.6 están `[x]`. `apply-progress.md` acumula evidencia TDD de 54 filas y la sección `Remediación de los 23 fallos preexistentes de test:api`. No se edita `tasks.md`. La fase verifica por inspección que las tareas no están solo marcadas: existen artefactos, pruebas y salidas runtime citadas.

### Build & Tests Execution

**Type check**: ✅ Passed
```text
npx tsc --noEmit
exit 0; salida raw sha256=86bec290d0e588a2bd4ff1ee2dc89a482bd36b8bfa52453018d1475e306f13ce
```

**Build**: ✅ Passed
```text
npm run build
exit 0; `✓ Compiled successfully`; `✓ Generating static pages (10/10)`; 50 `route.ts` no movidos
raw sha256=b9285e8d3f334d35d259b825fd03862bf1bc163686d0606713fdb7cf24643d2f
```

**Tests `npm run test:api`**: ✅ `801 passed / 801 total`; exit 0
```text
npm run test:api
Test Files  77 passed (77)
Tests  801 passed (801)
raw sha256=0bfc1253951b75803ab996087b3c34eb167f63fd2d19336131669d538c151675
```

**Tests `npm test` (Views)**: ⚠️ `53 passed / 15 failed / 68 total`; exit 1; preexistente; paridad exacta de base; no cuenta contra `test_exit_code`
```text
npm test
Test Files  4 failed | 5 passed (9)
Tests  15 failed | 53 passed (68)
fallos preexistentes en tests/Views/**; salida raw sha256=09da6f361d4238fad78c912d1346ca04d834aede6674f479eeeb3878493b13e0
```

**Lint**: ⚠️ `951 errors / 0 warnings`; exit 1; preexistente; paridad exacta de base; no cuenta contra `test_exit_code`
```text
npm run lint
exit 1; `951 problems (951 errors, 0 warnings)`; salida raw sha256=b2ca2474952f88ca007c52e3c37b6d001d04ebf46c54f50050afcff4a881ffd5
```

**Coverage**: ➖ Not available; no hay herramienta de cobertura configurada; no se ejecutó `--coverage`; no se marca como fallo.

### Evidencia y hashes

- Los hashes son `sha256` en hexadecimal minúscula. `test_output_hash` cubre la salida combinada `stdout`+`stderr` en bruto, bytes exactos, sin normalización, del comando `test_command`; `build_output_hash` cubre igual salida combinada del comando `build_command`. Se conservan avisos `npm notice`, secuencias ANSI, `Start at`, espaciado y `Duration` tal como salieron en esta ejecución. `test_exit_code` y `build_exit_code` reflejan el código real del proceso.
- La salida raw capturada para `npx tsc --noEmit`, `npm test` y `npm run lint` se hashea con el mismo método. Los digests actuales son, respectivamente, `sha256:86bec290d0e588a2bd4ff1ee2dc89a482bd36b8bfa52453018d1475e306f13ce`, `sha256:09da6f361d4238fad78c912d1346ca04d834aede6674f479eeeb3878493b13e0` y `sha256:b2ca2474952f88ca007c52e3c37b6d001d04ebf46c54f50050afcff4a881ffd5`.
- `evidence_revision` no reutiliza el valor anterior. Es `sha256:881f76f1b4afca95f4700bb42d89ca5060038237a29cf81b3c4c3096b2c081c5`, calculado sobre un manifiesto canónico temporal con claves ordenadas y `\n` final, que incluye `schema`, change, modo, `requirements=10/10`, `scenarios=10/10`, comandos, exit codes, digests raw de test/build/tipo/paquetes/lint, `spec_sha256`, `tasks_sha256`, `apply_progress_sha256`, `tasks=54/54`, `route_ts=50/50 unmoved`, `frozen_api_behavior=unchanged`, `remediation=22 test-only corrections; one source character in Views/js/admin.js:25`, `critical=0`, `warnings_retained=true`, `suggestions_retained=true`.
- `spec_sha256=a6ae43246c440572899421a4f5fb5d3e28c895cf1cae98236777c6635cded0c8`; `tasks_sha256=e582372c911a76c637f15026c290afdd47faba290f3a96621a41e43e44ebf389`; `apply_progress_sha256=49df7b3168dbb8bbe2a02641d098a4cadbabe8d05a2102fe0f1959df3ef5447c`.

### Spec Compliance Matrix

| Requirement | Scenario | Test | Result |
|-------------|----------|------|--------|
| AM-01 Contrato HTTP congelado | Comparación antes y después | `tests/Unit/arquitectura/closure-boundaries.test.ts > keeps the 50 route adapters in place`; `tests/Feature/api/clientes.route.test.ts`; `tests/Feature/api/auth-wire-snapshot.test.ts`; `tests/Feature/api/vehiculo-wire-snapshot.test.ts`; `tests/Feature/api/horario-bloqueado-wire-snapshot.test.ts`; `tests/Feature/api/inventario-wire-snapshot.test.ts`; `tests/Feature/api/cita-wire-snapshot.test.ts`; `tests/Feature/api/servicio-wire-snapshot.test.ts`; `tests/Feature/api/comentario-wire-snapshot.test.ts`; `tests/Feature/api/*`; `npm run test:api` 801/801 | ✅ COMPLIANT |
| AM-02 Errores, autorización y propiedad | Error tras la migración | `tests/Feature/api/auth-wire-snapshot.test.ts` 400/401/409; `tests/Unit/arquitectura/closure-boundaries.test.ts > closure error boundary`; `src/application/errors/error-aplicacion.ts`; `src/interfaces/http/errors/mapper.ts`; `src/interfaces/http/middleware/index.ts` | ✅ COMPLIANT |
| AM-03 Puertos sin cambio funcional | Doble frente a adaptador | `tests/Unit/ports/cliente.port.test.ts`; `auth.port.test.ts`; `vehiculo.port.test.ts`; `horario-bloqueado.port.test.ts`; `repuesto-inventario.port.test.ts`; `cita.port.test.ts`; `servicio.port.test.ts`; `comentario.port.test.ts`; nueve `tests/Unit/ports/*.test.ts` + `dependencias-capas.test.ts` → 55/55 | ✅ COMPLIANT |
| AM-04 Regla de dependencias y su aplicación | Importación prohibida | `tests/Unit/arquitectura/dependencias-capas.test.ts` (`scanLayers` + alias + ESLint); `config/eslintrc.json` `no-restricted-imports`; `npm run test:api`; `npm run lint` sin errores nuevos | ✅ COMPLIANT |
| AM-05 Dominio contractual y adaptadores | Adaptador de `cliente` | `src/domain/entities/*`, `src/domain/ports/*` solo tipos; `tests/Unit/ports/cliente.port.test.ts`; `SupabaseClienteRepository` delega `Models/*`; sin SQL/RLS/credenciales | ✅ COMPLIANT |
| AM-06 Estrategia A sin rebase | Resolución de alias | `tsconfig.json` cinco alias antes de `@/lib/*`; sin mover raíz; sin `openspec/config.yaml`; `npx tsc --noEmit` exit 0; `tests/Unit/arquitectura/dependencias-capas.test.ts > resolves five new aliases before @/lib/*` | ✅ COMPLIANT |
| AM-07 Diez cortes reversibles | Reversión del corte 1 | commits locales corte 0 `f12bf95` … corte 9 `c7bc5cc`; `cliente` primero; nueve rebanadas `cliente`,`auth/usuario`,`vehiculo`,`horario-bloqueado`,`repuesto`,`inventario`,`cita`,`servicio`,`comentario`; `repuesto`+`inventario` corte 5 juntos; ADR 002 corte 9; reversión documentada por corte; `closure-boundaries.test.ts` en verde | ✅ COMPLIANT |
| AM-08 Contrato por rebanada | Contrato de `cliente` | `src/domain/ports/*`; `src/application/use-cases/*`; `src/infrastructure/repositories/*`; `tests/Unit/ports/*.test.ts` con `satisfies`; `as unknown as` retirado por rebanada; `npx tsc --noEmit` exit 0 | ✅ COMPLIANT |
| AM-09 Ciclo `cita`/`servicio` | Orden de servicio desde una cita | `LecturaServiciosPort`, `LecturaCitasPort`, `LecturaBloqueosPort`, `LecturaVehiculosPort`; `OrdenServicioPort`; adaptadores `Supabase*ParaCita`; sin importar casos de uso ajenos; `tests/Unit/ports/cita.port.test.ts > tres vistas sin caso de uso ajeno`; `servicio.port.test.ts`; `tests/Unit/arquitectura/comentario-boundary.test.ts` | ✅ COMPLIANT |
| AM-10 Criterios de verificación | Cierre del corte 9 | `npx tsc --noEmit` 0; `npm run build` 0; `npm run test:api` 801/801; `npm test` 15/53 sin fallos nuevos; `npm run lint` 951 sin fallos nuevos; `npm test` no disminuye verde; 50 URL byte-estables; guard de arquitectura activo; `tests/Unit/arquitectura/closure-boundaries.test.ts` | ✅ COMPLIANT |

**Compliance summary**: 10/10 scenarios compliant (10 requirements, 10 scenarios). La evidencia runtime proviene de pruebas que pasaron; no se cuenta verificación solo estática. Los `WARNING` documentales no cambian la compliance de escenarios.

### Correctness (Static Evidence)

| Requirement | Status | Notes |
|------------|--------|-------|
| AM-01 | ✅ Implemented | 50 `route.ts` bajo `src/app/api`, sin moverse; `route.ts` reexporta controladores; cero cambio de salida. |
| AM-02 | ✅ Implemented | `ApiError` heredado intacto; `ErrorAplicacion`→`toApiError`; `handleApiError`; auth/roles/propiedad sin cambio; `estado`/`rango` fuera de alcance. |
| AM-03 | ✅ Implemented | Puertos + adaptadores delgados delegan en `Models/*`; paridad adaptador/doble; sin lógica ni efectos nuevos. |
| AM-04 | ✅ Implemented | `domain/`+`application/` sin `next`,`@supabase/`,`@/lib/`,`@/Models/`,`@/Services/`,`@/Controllers/`,`@/Core/`,`@/Helpers/`,`node:`,`cloudflare`,`process.env`; guard + ESLint activos. |
| AM-05 | ✅ Implemented | `domain/` solo contratos/tipos; sin extracción de servicios; `LIKE`/normalización siguen en servicios; adaptadores sin SQL/RLS/credenciales/despliegue. |
| AM-06 | ✅ Implemented | Estrategia A; capas en `app/src/`; cinco alias antes de `@/lib/*`; sin rebase `@/`; sin mover raíz; sin `openspec/config.yaml`. |
| AM-07 | ✅ Implemented | Diez cortes reversibles; `cliente` primero; nueve rebanadas; `repuesto`+`inventario` juntos; ADR 002 al cierre. |
| AM-08 | ✅ Implemented | Por rebanada puerto+adaptador+caso de uso+prueba `satisfies`; `as unknown as` retirado por rebanada. |
| AM-09 | ✅ Implemented | Ciclo `cita`/`servicio` roto por vistas de lectura; sin importar casos de uso ajenos. |
| AM-10 | ✅ Implemented | `tsc`+`build` verdes; `test:api` 801/801; no fallos nuevos; `npm test`/lint baseline; 50 congeladas; guard activo. |

### Dependency rule, boundary, cycle evidence

- **domain libre de framework/Models**: `src/domain/**` no importa `next`, `@supabase/*`, `@/lib/*`, `@/Models/*`, `@/Services/*`, `@/Controllers/*`, `@/Core/*`, `@/Helpers/*`, `node:*`, `cloudflare`, ni `process.env`. `src/application/**` idem. `tests/Unit/arquitectura/dependencias-capas.test.ts` `scanLayers(process.cwd())` = `[]`. `config/eslintrc.json` `overrides` `no-restricted-imports` con misma lista. `npm run lint` sin errores nuevos en `src/domain`/`src/application`.
- **ESLint guard + dependencias-capas.test.ts activos y en verde**: `npm run test:api` incluye `tests/Unit/arquitectura/dependencias-capas.test.ts`; `npm run lint` aplica `no-restricted-imports`. AM-04 scenario `Importación prohibida` cubierto.
- **Closure-boundary test**: `tests/Unit/arquitectura/closure-boundaries.test.ts` — `toApiError` preserva `statusCode/code/message/details/datos`, `toJSON` byte a byte; `datos` omitido si no hay payload; fachadas reexportan por identidad; 50 `route.ts`; ADR 002; docs. `tests/Unit/arquitectura/comentario-boundary.test.ts` — `ComentarioService` importa puerto `@/domain/ports/comentario`, no `@/lib/repositories`.
- **Ciclo `cita`/`servicio` truly broken**: `CitaService` no importa `ServicioService`; `ServicioService` no importa `CitaService`. `CitaService` usa `OrdenServicioPort`/`LecturaServiciosPort`; `ServicioService` usa `LecturaCitasPort` (`Pick<CitaRepositoryPort,"obtenerPorId">`); adaptadores delegan en repositorios concretos, no en casos de uso. Sin importaciones cruzadas en `src/application/use-cases`. Vistas `LecturaServiciosPort`,`LecturaCitasPort`,`LecturaBloqueosPort`,`LecturaVehiculosPort`.
- **`as unknown as`**: retirado por rebanada; 0 en `src/domain`/`src/application`; archivos de rebanada 0. Remanentes en árbol rastreado (8): 2 `Controllers/*-pdf` (`pdfBytes as unknown as BodyInit`), 5 en `tests/Unit/services/recibo-pdf.service.test.ts`, 1 mención en texto ADR 002; fuera de rebanadas y sin cambio funcional. La remediación de `test:api` no añade coerces.
- **50 `route.ts` unmoved**: `git` cuenta 50 `route.ts` bajo `src/app/api`; `closure-boundaries` `rutasApi().toHaveLength(50)`; ningún `route.ts` movido; contrato de 50 URL/métodos/códigos/envolturas byte-estable. 50 `route.ts` no se movieron; comportamiento API congelado sin cambios.

### Byte-exact wire snapshots across nine slices

Nueve rebanadas. Snapshots byte-exactos (`status` + `await r.text()` exacto; envolturas `success/data/message`, `meta`, `datos`, `details`):

- `cliente`: `tests/Feature/api/clientes.route.test.ts`; corte 1 `clientes.route.test.ts` 11/11; 4/4 harness; API congelada.
- `auth/usuario`: `tests/Feature/api/auth-wire-snapshot.test.ts` 4/4; 400 `BAD_REQUEST`, 409 `CONFLICT`, 409 `POSIBLE_DUPLICADO`, 401 `UNAUTHORIZED`.
- `vehiculo`: `tests/Feature/api/vehiculo-wire-snapshot.test.ts` 2/2; `GET /api/vehiculos`, `GET /api/clientes/:id/vehiculos`; `vehiculo-busqueda`/`mis-vehiculos`.
- `horario-bloqueado`: `tests/Feature/api/horario-bloqueado-wire-snapshot.test.ts` 4/4; abastecimiento GET/POST, conflictos GET, disponibilidad GET.
- `repuesto` + `inventario`: `tests/Feature/api/inventario-wire-snapshot.test.ts` 2/2; `GET /api/inventario/stock/[id]`, `GET /api/inventario/movimientos`; stock/movimientos.
- `cita`: `tests/Feature/api/cita-wire-snapshot.test.ts` 5/5; `GET /api/citas/alertas`, `GET /api/citas/disponibilidad`, `GET/POST /api/citas`, `POST /api/citas/[id]/confirmar`; cancelación automática byte-estable.
- `servicio`: `tests/Feature/api/servicio-wire-snapshot.test.ts` 5/5; `GET/POST /api/servicios`, `GET /api/servicios/[id]/costo`, `GET /api/servicios/[id]/consumos`, `POST /api/servicios/[id]/concluir`; `tiempo_trabajo:0` en creación.
- `comentario`: `tests/Feature/api/comentario-wire-snapshot.test.ts` 4/4; `GET/POST /api/comentarios`, `DELETE /api/comentarios/[id]`; 403 por citas atendidas; 204 vacío.
- Corte 9 cierre: comparación antes/después de las 50 respuestas; envolturas `*-wire-snapshot` intactas; `npm run test:api` 801/801.

### Coherence (Design)

| Decision | Followed? | Notes |
|----------|-----------|-------|
| Estrategia A; capas en `app/src/`; no rebase `@/`; no mover raíz | ✅ Yes | `tsconfig` cinco alias; `src/app` intacto; sin `openspec/config.yaml`. |
| `route.ts`, controladores y respuestas byte-estables | ✅ Yes | 50 `route.ts`; snapshots; `src/interfaces/http` fachadas delgadas; remediación no cambia API congelada. |
| `Services/` conserva API/reglas; recibe puertos; delega una operación | ✅ Yes | `CitaService`/`ServicioService`/… reciben puertos; `LIKE`/normalización/aritmética en servicios. |
| `infrastructure/` adapta repositorios concretos; sin SQL/RLS/credenciales | ✅ Yes | `SupabaseXxx…` `satisfies`; delega `Models/*`. |
| `domain/` solo contratos/tipos; sin entidades nuevas/extracción | ✅ Yes | type-only; sin nuevos servicios. |
| Puertos con firmas `Models/*`; `satisfies`; sin `as unknown as` | ✅ Yes | por rebanada. |
| Casos de uso delgados; sin casos ajenos | ✅ Yes | sin cross-imports en `application`. |
| Vistas de lectura rompen ciclo `cita`/`servicio` | ✅ Yes | `Lectura*`. |
| `ErrorAplicacion` en `application`; `toApiError` en `interfaces/http`; `ApiError`; envelope no cambia | ✅ Yes | `closure-boundaries`. |
| `src/config/env.ts` fachada; no renombra/valor/credencial; no rewiring | ✅ Yes | `tests/Unit/config/env-facade.test.ts` 3/3; luego 9/9; `forEach`. |
| ADR 002 supera ADR 001; vigencia; estrategia B diferida | ✅ Yes | `openspec/decisions/002-modular-monolith.md`. |
| `config/README.md` + `openspec/specs/README.md` actualizados | ✅ Yes | monolito modular; `src/domain`; `src/application`; ADR 002. |
| Diez cortes reversibles; `stacked-to-main` | ✅ Yes | commits corte 0→9; reversión por corte. |
| Fuera de alcance respetado | ✅ Yes | sin SQL/RLS/credenciales/despliegue/PR remoto; sin mover root; sin `estado`/`rango`; `taller-adrian`/`respaldo` intactos. |

### ADR 002 correctness + documentation consistency

- **ADR 002** (`openspec/decisions/002-modular-monolith.md`): `Estado: Aceptado. Esta decisión supera a ADR 001 a partir del corte 9.`; referencia `openspec/decisions/001-use-mvc.md`; estrategia A; cinco alias antes de `@/lib/*`; capas; `satisfies`; `Lectura*`; `ErrorAplicacion`→`ApiError`; guard; `src/config/env.ts`; `route.ts` 50 byte-estables; **estrategia B diferida**; **vigencia ADR 001** preservada; `config/README.md` + `openspec/specs/README.md`. Closure test verifica `/supera a ADR 001/i`, `001-use-mvc.md`, `src/domain`, `/estrategia B/i`, `/vigencia/i`.
- **Docs**: `config/README.md` monolito modular ADR 002; `src/domain`/`src/application`; `src/config/env.ts`; `openspec/specs/README.md` ADR 002 + capas; `openspec/diagrams/architecture.md` referenciado. No `openspec/config.yaml`. `openspec/changes/**` no versionado.
- **Consistencia con criterio del propietario**: `tsc`/`build` verdes; `test:api` 801/801; `npm test` 15/53 sin fallos nuevos; `lint` 951 sin fallos nuevos; 50 congeladas; AM-01–AM-10 `COMPLIANT`; 54/54.

### Strict TDD verification

#### TDD Compliance

| Check | Result | Details |
|-------|--------|---------|
| TDD Evidence reported | ✅ | `apply-progress.md` `Evidencia del ciclo TDD` 54 filas + `Remediación de los 23 fallos preexistentes de test:api`. |
| All tasks have tests | ✅ / ⚠️ | Rebanadas + verificación; tareas de cierre `Sin prueba nueva` registradas honestamente; `0.4`,`1.5`,`2.5`,`3.5`,`4.5`,`5.4`,`7.5`,`9.6` verificación sin prueba nueva; `8.4`/`8.5`/`6.5` desviaciones conservadas. |
| RED confirmed (tests exist) | ✅ / ⚠️ | RED estructural `Cannot find package...`/`Cannot find module...`; archivos verificados; excepciones registradas cut6 `6.5`, cut8 `8.4`,`8.5`; remediación posterior no inventa RED. |
| GREEN confirmed (tests pass) | ✅ | Pruebas citadas pasan; `npx tsc --noEmit` 0; `npm run test:api` 801/801; `npm run build` 0; `npm test` y lint baseline no bloquean. |
| Triangulation adequate | ✅ / ⚠️ | `satisfies`, paridad, casos 2+; `➖ Single` cuando un escenario; remediación de pruebas no reduce cobertura; `npm test` total no incluye `test:api`. |
| Safety Net for modified files | ✅ / ⚠️ | Bases registradas; `N/A (archivo nuevo)` verificado; preexistente `cita.service` reconocido históricamente; ahora `test:api` 801/801. |

#### Test Layer Distribution

| Layer | Tests | Files | Tools |
|-------|-------|-------|-------|
| Unit | mayoría | `tests/Unit/**` incl `tests/Unit/ports`, `tests/Unit/arquitectura`, `tests/Unit/config`, `tests/Unit/services`, `tests/Unit/validations` | vitest backend |
| Integration HTTP | wire snapshots + route + registro/bootstrap/cita | `tests/Feature/api/**`, `tests/Feature/auth/**` | vitest + NextRequest |
| E2E | 0 | 0 | not installed |
| **Total** | **801 api / 68 views** | **77+9** | |

#### Changed File Coverage

`Coverage analysis skipped — no coverage tool detected`. No se ejecutó `--coverage`; `npx tsc --noEmit` + tests runtime. No se marca como fallo.

#### Assertion Quality

No tautologías (`expect(true).toBe(true)`, `expect(1).toBe(1)`, `assert True`). No ghost loops. No assertions sin producción. No CSS. Las pruebas comparan valores concretos byte-exactos; `satisfies`. `toEqual([])` en `dependencias-capas`/`servicio.port`/`horario-bloqueado` tiene contraparte no-vacía; `scanLayers(process.cwd())=[]`. La remediación corrige pruebas sin añadir aserciones triviales.

Hallazgos menores preexistentes no bloqueantes conservados (no atribuibles a una regresión nueva): `.toBeDefined()` type-only combinado en `servicio.service.test.ts` `registrarConsumo`; `franjas-tiempo-real` `mock.results[0].value`; `as unknown as` en `tests/Unit/services/recibo-pdf.service.test.ts` fuera de rebanadas; `as unknown as` removido por rebanada pero no globalmente. No se reclasifican como `CRITICAL`.

**Assertion quality**: 0 CRITICAL; hallazgos menores preexistentes no atribuibles; `WARNING` no bloqueantes conservados.

#### Quality Metrics

**Linter**: ⚠️ 951 errors preexistentes; 0 warnings; sin errores nuevos; no bloquean `test_exit_code`.
**Type Checker**: ✅ No errors (`npx tsc --noEmit` exit 0).

### Honest TDD deviations (recorded, not manufactured)

- **Cut 6 task 6.5**: `tests/Feature/api/cita-wire-snapshot.test.ts` written **after** implementation, not pre-RED; `RED` marked `FALLÓ`; `GREEN` 5/5; `tsc`/`build`/`test:api`/`npm test`; `lint` back to 952 then 951; diff IDs 0. Also `OrdenServicioPort extends LecturaServiciosPort` 4th param; `LecturaBloqueosPort` reexported; legacy doubles use port aliases + full rows instead of full `satisfies`; `cancelarVencidas` byte-exact cut; confirmation idempotence. La evidencia histórica no se reescribe; la verificación actual reporta `test:api` 801/801.
- **Cut 8 task 8.4**: `as unknown as` removal has **no possible RED** because slice already had zero coerces; verified by absence + `tsc` exit 0; `RED` `FALLÓ`; no new test; `n/a`.
- **Cut 8 task 8.5**: four wrappers captured as **approval before refactor** and already passed; no RED of missing code; `RED` `FALLÓ`; `GREEN` 4/4; 11 new; diff 0. La desviación cut6 permanece.
- Otras desviaciones registradas no reescritas: cut7 `tiempo_trabajo:0` expectation adjusted before refactor (RED adjusted); `LecturaCitasPort` Pick; `LecturaCitasAtendidasPort` derived; `Pick<Inventario...>`; `LecturaClientesPort` Pick; `Pick<ClientePort>`; `Pick<ComentarioRepositoryPort>`; `contar()` en puerto; `OrdenServicioPort`; `LecturaRepuestosPort`/`LecturaVehiculosPort` reuse; local aliases vs full `satisfies` for 400-line; `forEach` vs Map iteration; `Promise<ClienteRow[]>`; forwarding single arg when scope undefined; no `as unknown as`.
- Cut9: `9.2` approval no new RED; `9.6` verification no new test; ADR green intermedio `to contain '001-use-mvc.md'` fixed artifact not test; ES5 `forEach`; cut6/8 preserved. Un fallo intermedio del verde del ADR se corrigió en el artefacto, no en la prueba. Las desviaciones heredadas de los cortes 6 y 8 permanecen registradas y no se reescribieron.
- **Remediación posterior autorizada**: 22 correcciones solo de pruebas + un carácter en `Views/js/admin.js:25`; no es RED/TDD nuevo de producción; no se oculta ninguna desviación anterior; `test:api` pasa a 801/801; `npm test` y lint siguen baseline. Esta fase no corrige fuente ni pruebas.

### Issues Found

**CRITICAL**: None.

**WARNING**: 
- `npm test` (Views) sigue en rojo con paridad exacta de base: `tests/Views/**`, `15 failed / 53 passed / 68 total`, exit 1, preexistentes; no hay fallos nuevos; no cuenta contra `test_exit_code`. La nota previa que citaba `npm test` cambiado queda actualizada. 
- `npm run lint` sigue en rojo con paridad exacta de base: `951 problems (951 errors, 0 warnings)`, exit 1, preexistentes; no hay errores nuevos; `lint 951` ya es la base medida, no `952` en esta ejecución. La nota previa sobre `951 already`/`952` se actualiza. 
- `AM-10` en `specs/arquitectura-modular/spec.md` recuperada todavía dice base `952` errores de `npm run lint` preexistentes en `main`, `23 fallos de test:api`, y no incorpora explícitamente "delta-verde"; la paridad medida ahora es `npm test` 15/53, `lint` 951, `test:api` 801/801. No se edita la spec; sincronización documental pendiente. 
- `tasks.md` corte 9.6 dice "66 pruebas y cero importaciones prohibidas" mientras suite total actual `801/801`; la "66" no es total; `npm test` Views `68` es suite separada. No se edita `tasks.md`. 
- `apply-progress.md` conserva evidencia histórica del corte 9 con `23` fallos preexistentes antes de remediación y no lista explícitamente los `23` IDs normalizados; la sección de remediación registra los `23` corregidos y esta verificación ejecuta `801/801`. No bloquea; evidencia histórica no se reescribe. 
- `ADR 001` no cambia `Estado: Aceptado`; la superación se declara en ADR 002. No contradice, pero doc no marca `Superado`. 
- Assertion quality menor preexistente: `.toBeDefined()` type-only combinado en `servicio.service.test.ts` `registrarConsumo`; `franjas-tiempo-real` `mock.results[0].value`; `as unknown as` en `recibo-pdf.service.test.ts`; `as unknown as` removido per slice pero no globalmente. `0 CRITICAL`. 

**SUGGESTION**: 
- Sincronizar `AM-10` con criterio actual (`test:api` 801/801, `npm test` 15/53 baseline, `lint` 951 baseline, delta-verde/no fallos nuevos) y aclarar política para `npm test`/lint rojos preexistentes. No se modifica spec en esta fase. 
- Aclarar "66" vs `801/801` en `tasks.md` corte 9.6; "66" no es total. 
- Marcar `ADR 001` `Superado por ADR 002` si se mantiene índice de ADRs. 
- Reducir `WARNING`s de assertion quality preexistentes. 
- Corregir separadamente `estado`/`rango` (fuera de alcance); `npm test` y lint rojos de baseline pueden tratarse como trabajo separado si se quiere verde total, no por este cambio. 
- Registrar lista explícita histórica de los `23` IDs normalizados si se quiere auditar la remediación, aunque ya no sea necesario para la puerta actual.

### Verdict

`PASS` (sobre `gentle-ai.verify-result/v1`): `test_exit_code=0`, `build_exit_code=0`, `npx tsc --noEmit` exit 0, `npm run test:api` `801/801`, `npm run build` exit 0, `blockers=0`, `critical_findings=0`, `requirements=10/10`, `scenarios=10/10`, tareas `54/54`, 50 `route.ts` no movidos, API congelada sin cambios. No hay `CRITICAL`. `npm test` sigue `15 failed / 53 passed / 68` con paridad exacta; `npm run lint` sigue `951 errors / 0 warnings` con paridad exacta; se conservan `WARNING`/`SUGGESTION` no bloqueantes. Remediación documentada: 22 correcciones solo de pruebas + un carácter en `Views/js/admin.js:25`; sin cambios en comportamiento API congelado.

**Severity counts**: `CRITICAL` 0; `WARNING` 7; `SUGGESTION` 6; `blockers` 0.

¿Listo para `sdd-archive`? **Sí**, si el validador `gentle-ai sdd-verify-validate --input <verify-report.md> --requirements 10 --scenarios 10` confirma `valid=true` con `verdict=pass`; no hay bloqueadores ni `CRITICAL`, `test_exit_code=0`, `build_exit_code=0`, requisitos/escenarios `10/10`, tareas `54/54`. Los `WARNING` documentales no bloquean; `npm test` y `npm run lint` permanecen rojos con paridad de base explícita. Esta fase no ejecuta `sdd-attempt`, no archiva, no commitea, no hace push, no abre PR ni despliega.

## Key Learnings

1. La remediación autorizada deja `npm run test:api` en `801 passed / 801 total` con exit 0 sin relajar validación del servidor.
2. El único cambio de fuente es un carácter en `Views/js/admin.js:25`, alineando el respaldo de `PLACA` del navegador con el servidor.
3. `npm test` permanece `15 failed / 53 passed / 68` con paridad exacta de base y `npm run lint` permanece `951 errors / 0 warnings`.
4. `npx tsc --noEmit` y `npm run build` salen con código 0, sin errores nuevos y sin mover los 50 `route.ts`.
5. Las desviaciones TDD de corte 6 tarea 6.5 y corte 8 tareas 8.4/8.5 se conservan sin reescribir la evidencia histórica.
