# Tareas: monolito modular con repositorio en `app/`

Diez cortes reversibles, TDD estricto y cero cambio funcional. Cubre AM-01–AM-10 y los diez cortes del diseño. Fuera de alcance: fugas de `estado`/`rango`.

## Previsión de carga de revisión

Estrategia de entrega: `ask-on-risk` con PR encadenados aprobados por el propietario; estrategia de cadena `stacked-to-main`.

Decision needed before apply: Yes
Chained PRs recommended: Yes
400-line budget risk: High

| Corte | Líneas | Prueba enfocada | Harness | Reversión |
|-------|--------|-----------------|---------|-----------|
| 0 | ~120 | `npm run test:api`, `npm run lint` | N/A: sin código de ejecución | Quitar alias, prueba, regla y borrador de ADR |
| 1 | ~250 | `npm run test:api -- clientes` | `tests/Feature/api/clientes.route.test.ts` | Restaurar constructor de `ClienteService` |
| 2 | ~180 | `npm run test:api -- auth` | login, registro, logout (400/401/409) | Restaurar importaciones previas |
| 3 | ~220 | `npm run test:api -- vehiculos` | `vehiculo-busqueda`, `mis-vehiculos` | Restaurar tipo concreto |
| 4 | ~220 | `npm run test:api -- bloqueos` | disponibilidad y solapamientos | Restaurar constructor |
| 5 | ~300 | `npm run test:api -- repuestos` | stock y movimientos | Revertir ambos juntos |
| 6 | ~370 | `npm run test:api -- citas` | agenda y cancelación automática | Restaurar cuatro parámetros; borrar vistas |
| 7 | ~370 | `npm run test:api -- servicios` | consumos y fecha futura | Restaurar cinco parámetros |
| 8 | ~250 | `npm run test:api -- comentarios` | límite de citas atendidas | Restaurar constructor |
| 9 | ~350 | `npm run test:api`, `npm test` | comparación de las 50 respuestas | Revertir fachadas, `env.ts` y ADR |

Los cortes 6 y 7 requieren control estricto del límite de 400 líneas.

## Corte 0 — Cimientos (AM-04, AM-06)

- [x] 0.1 Rojo: `tests/Unit/arquitectura/dependencias-capas.test.ts` falla con `@/Models/*` en `src/domain/**`; descubierto por `npm run test:api`.
- [x] 0.2 Insertar cinco alias en `tsconfig.json` antes de `@/lib/*`; sin rebase, sin mover raíz, sin `openspec/config.yaml`.
- [x] 0.3 Añadir `no-restricted-imports` en `config/eslintrc.json` con la misma lista de patrones.
- [x] 0.4 Verificación delta-verde: `tsc --noEmit` exit 0; `npm run test:api` con 23 fallos preexistentes y 690/713 pruebas en verde (base 684/707); `npm run lint` con 952 errores preexistentes y ninguno en archivos nuevos. Criterio ajustado por decisión del propietario. Pendiente: `tsc --noEmit` está en verde, pero `test:api` (23 fallos) y `lint` (952 errores) ya fallaban en `main` antes del corte 0; son fallos preexistentes ajenos al alcance. Ver `apply-progress.md`.

## Corte 1 — `cliente` (AM-03, AM-05, AM-08)

- [x] 1.1 Rojo: prueba de `ClientePort` con doble `satisfies`; falla por puerto ausente.
- [x] 1.2 Crear puerto en `src/domain/ports/`, adaptador `SupabaseClienteRepository` en `src/infrastructure/repositories/` que delega en `Models/ClienteRepository`, y caso de uso en `src/application/use-cases/`.
- [x] 1.3 Tipar al puerto el constructor de `ClienteService`.
- [x] 1.4 Retirar `as unknown as` de la rebanada.
- [x] 1.5 Verde por delta: `npm run test:api` 23 fallos preexistentes y 699/722 en verde (base 690/713); `npm test` 15 fallos preexistentes sin cambios; `tsc --noEmit` y `npm run build` en verde. Ver `apply-progress.md`.

## Corte 2 — `auth/usuario` (AM-02, AM-08)

- [x] 2.1 Rojo: contratos `AutenticacionPort`, `GestionCuentasPort`, `RevocacionSesionesPort` con doble `satisfies`.
- [x] 2.2 Adaptadores sobre `Core/auth/*` y `src/app/api/_lib/crear-cuenta.ts`; caso de uso de creación compensada; sin tocar Auth ni `cliente.auth_uid`.
- [x] 2.3 Tipar al puerto las importaciones de los controladores de autenticación.
- [x] 2.4 Retirar `as unknown as` de la rebanada.
- [x] 2.5 Verde: cuatro comandos; 400/401/409 byte-estables. Ver `apply-progress.md`.

## Corte 3 — `vehiculo` (AM-05, AM-08)

- [x] 3.1 Rojo: contratos `VehiculoRepositoryPort` y `AlmacenamientoFotosPort` con doble `satisfies`.
- [x] 3.2 Adaptadores delegados y caso de uso de búsqueda y lectura por cliente; sin SQL ni Storage directo en `application/`.
- [x] 3.3 Tipar al puerto el constructor de `VehiculoService`.
- [x] 3.4 Retirar `as unknown as` de la rebanada.
- [x] 3.5 Verde: cuatro comandos; `vehiculo-busqueda` y `mis-vehiculos` iguales.

## Corte 4 — `horario-bloqueado` (AM-05, AM-08, AM-09)

- [x] 4.1 Rojo: contratos `HorarioBloqueadoRepositoryPort` y `LecturaBloqueosPort` con doble `satisfies`.
- [x] 4.2 Adaptador delegado y caso de uso de abastecimiento y solapamientos; reglas `LIKE` y normalización siguen en servicios.
- [x] 4.3 Tipar al puerto el constructor de `HorarioBloqueadoService`.
- [x] 4.4 Retirar `as unknown as` de la rebanada.
- [x] 4.5 Verde: cuatro comandos; disponibilidad byte-estable.

## Corte 5 — `repuesto`/`inventario` (AM-05, AM-08)

- [x] 5.1 Rojo: contratos `RepuestoRepositoryPort` e `InventarioRepositoryPort` con doble `satisfies`.
- [x] 5.2 Adaptadores delegados, caso de uso de stock y vistas de lectura para `servicio`; sin casos de uso ajenos.
- [x] 5.3 Tipar al puerto ambos servicios; retirar `as unknown as` de los dos cortes juntos.
- [x] 5.4 Verde: cuatro comandos; stock y movimientos iguales.

## Corte 6 — `cita` (AM-08, AM-09)

- [x] 6.1 Rojo: `CitaRepositoryPort` (14 operaciones) y vistas `LecturaVehiculosPort`, `LecturaBloqueosPort`, `LecturaServiciosPort` con doble `satisfies`.
- [x] 6.2 Adaptadores de las vistas y casos de uso de agenda, alertas y confirmación; sin importar casos de uso de `servicio`.
- [x] 6.3 Tipar al puerto los cuatro parámetros del constructor de `CitaService`.
- [x] 6.4 Retirar `as unknown as` de la rebanada.
- [x] 6.5 Verde: cuatro comandos; cancelación automática byte-estable.

## Corte 7 — `servicio` (AM-08, AM-09)

- [x] 7.1 Rojo: `ServicioRepositoryPort` y contratos de consumos con doble `satisfies`.
- [x] 7.2 Adaptador delegado y caso de uso de costos y finalización; consume vistas, nunca casos de uso ajenos.
- [x] 7.3 Tipar al puerto los cinco parámetros del constructor de `ServicioService`.
- [x] 7.4 Retirar `as unknown as` de la rebanada.
- [x] 7.5 Verde: cuatro comandos; tiempos por cita y consumos iguales.

## Corte 8 — `comentario` (AM-08, AM-09)

- [x] 8.1 Rojo: contratos `ComentarioRepositoryPort` y `LecturaCitasAtendidasPort` con doble `satisfies`.
- [x] 8.2 Adaptador delegado y caso de uso de publicación y moderación; solo conteo de citas atendidas.
- [x] 8.3 Tipar al puerto el constructor de `ComentarioService`.
- [x] 8.4 Retirar `as unknown as` de la rebanada.
- [x] 8.5 Verde: cuatro comandos; límite de citas atendidas igual.

## Corte 9 — Cierre (AM-01, AM-02, AM-03, AM-07, AM-10)

- [x] 9.1 Rojo: comparar antes y después las 50 URL, métodos, códigos y envolturas de `tests/Feature/api/**`.
- [x] 9.2 Rojo: paridad doble frente a adaptador en las nueve rebanadas: misma salida y efectos.
- [x] 9.3 Crear `ErrorAplicacion` en `src/application/errors/` y su mapa a `ApiError` en `src/interfaces/http/errors/`; heredados intactos hasta su corte.
- [x] 9.4 Fachadas delgadas en `src/interfaces/http/controllers/` y `src/interfaces/http/middleware/`; `src/config/env.ts` según decisión del propietario; `route.ts` intactos.
- [x] 9.5 Crear `openspec/decisions/002-modular-monolith.md` (supera a ADR 001, vigencia de ADR 001, estrategia B diferida) y actualizar `config/README.md` y `openspec/specs/README.md`.
- [x] 9.6 Verde: suite final `npm run test:api`, `npm test`, `tsc --noEmit`, `npm run build` con 66 pruebas y cero importaciones prohibidas.

## Decisiones del propietario

- [x] ADR 002 supera a ADR 001 en el corte 9.
- [x] `src/config/env.ts` se crea en el corte 9.
- [x] `as unknown as` se retira por rebanada.
- [x] Entrega en diez cortes encadenados con estrategia `stacked-to-main`.
- [x] Verificación por delta-verde frente a la base roja preexistente: cero fallos nuevos.
