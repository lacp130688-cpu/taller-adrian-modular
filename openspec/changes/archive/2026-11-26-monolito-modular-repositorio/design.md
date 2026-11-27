# Diseño: monolito modular por capas en `app/`

**Resultado:** cinco capas junto a `src/app`, puertos desde `Models/*`, diez cortes reversibles, cero cambio funcional. Cubre `AM-01`–`AM-10`.

## Enfoque técnico

Estrategia A. `route.ts`, controladores y respuestas quedan byte-estables. `Services/` conserva API y reglas, recibe puertos y delega una operación en un caso de uso. `infrastructure/` adapta los repositorios concretos; `domain/` solo declara contratos y tipos.

## Árbol y alias

```text
app/src/
  app/  middleware.ts                         (intactos)
  domain/{entities,value-objects,ports}/
  application/{use-cases,errors}/
  infrastructure/{repositories,supabase,mappers}/
  interfaces/http/{controllers,errors}/
  config/env.ts                              (corte 9)
```

Cinco claves nuevas en `tsconfig.json`, insertadas antes de `"@/lib/*"`: `@/domain/*`→`./src/domain/*`, `@/application/*`→`./src/application/*`, `@/infrastructure/*`→`./src/infrastructure/*`, `@/interfaces/*`→`./src/interfaces/*`, `@/config/*`→`./src/config/*`. Sin rebase de `@/*` ni movimiento de raíz; `@/config` no se usa hoy y no desplaza importaciones.

## Decisiones de arquitectura

| Opción | Sacrificio | Decisión y motivo |
|--------|-----------|-------------------|
| Capas en `src/` con alias nuevos | Coexistencia temporal con MVC raíz | Elegida: evita rebasear 627 usos de `@/` y toda la cadena de herramientas. |
| Tipos de fila propios en `domain` | Duplicación estructural controlada | Elegida: dominio no puede importar `@/lib/supabase/types`; el adaptador mapea explícitamente. |
| Puertos con firmas de `Models/*` | Idear interfaces más pequeñas | Elegida: `satisfies` detecta deriva frente a la clase concreta; sin entidades nuevas. |
| Doble con `satisfies`, sin `as unknown as` | Añadir `vi.fn()` que faltan | Elegida: el compilador valida el contrato en lugar de ocultarlo. |
| Casos de uso delgados por rebanada | una indirección adicional | Elegida: `AM-08` exige caso de uso; las reglas siguen en servicios/casos de uso. |
| Vistas de lectura para `cita`↔`servicio` | Contratos duplicados de solo lectura | Elegida: rompe el ciclo sin importar casos de uso ajenos. |
| Error propio mapeado en HTTP | Mapa nuevo junto a `handleApiError` | Elegida: dominio/application sin `Core/errors`; el envelope no cambia. |

## Puertos y adaptadores

Firmas derivadas de las clases reales: `ClienteRepository` (`listar`, `crear`, `obtenerConHistorial`, …), `CitaRepository` (14 operaciones), `ServicioRepository` (`listarTiemposPorCitas`, consumos) y equivalentes para las otras seis rebanadas. Cada `XxxPort` contiene solo los métodos que consume su servicio. `SupabaseXxxRepository satisfies XxxPort` delega con `constructor(delegate: XxxRepositoryPort = new XxxRepository())`, reenviando argumentos y resultados sin lógica, SQL, RLS ni credenciales. El delegate inyectable permite comparar adaptador y doble. El servicio cambia solo el tipo del parámetro; el controlador mantiene `new XxxService()`.

## Guard de dependencias

`tests/Unit/arquitectura/dependencias-capas.test.ts` (en `vitest.backend.config.mjs`) escanea `src/domain/**/*.ts` y `src/application/**/*.ts` con `node:fs`/`node:path`; rechaza: `next`, `@supabase/`, `@/lib/`, `@/Models/`, `@/Services/`, `@/Controllers/`, `@/Core/`, `@/Helpers/`, `node:`, `process.env`, `cloudflare`. En `config/eslintrc.json`, `overrides` con esos mismos globs y `no-restricted-imports.patterns` con la misma lista; `process.env` solo lo detecta la prueba.

## Cortes, TDD y verificación

| Corte | Rebanada | Primera prueba en rojo | Reversión |
|-------|----------|------------------------|-----------|
| 0 | Cimientos | `dependencias-capas.test.ts` | Quitar alias, prueba, regla y borrador de ADR |
| 1 | `cliente` | Contrato `ClientePort` + ruta `clientes` | Restaurar constructor concreto |
| 2 | `auth/usuario` | Contrato de token, cuenta, revocación | Restaurar importaciones previas |
| 3 | `vehiculo` | Contrato de vehículo y fotos | Restaurar tipo concreto |
| 4 | `horario-bloqueado` | Contrato de bloqueos y solapamiento | Restaurar constructor |
| 5 | `repuesto`/`inventario` | Contrato de catálogo y stock | Revertir ambos juntos |
| 6 | `cita` | Contrato de agenda y vistas | Restaurar cuatro parámetros |
| 7 | `servicio` | Contrato de órdenes y consumos | Restaurar cinco parámetros |
| 8 | `comentario` | Contrato de publicación y moderación | Restaurar constructor |
| 9 | Cierre | Comparación de las 50 respuestas | Revertir fachadas, `env.ts` y ADR |

Por corte: (1) prueba roja con doble `satisfies Port`; (2) puerto, adaptador y caso de uso; (3) cambiar el tipo del constructor y retirar `as unknown as` de la rebanada; (4) `npm run test:api`, `npm test`, `.\node_modules\.bin\tsc.cmd --noEmit`, `npm run build`. La comparación usa `tests/Feature/api/**` y una prueba que ejecuta el mismo caso con doble y adaptador, verificando salida y efectos idénticos.

## Ciclo, errores y entrega

`LecturaServiciosPort` (`listarTiemposPorCitas`), `LecturaCitasPort` (`contar`, `obtenerPorId`), `LecturaBloqueosPort` (`tieneBloqueoEn`, `listarPorFecha`) y `LecturaVehiculosPort` (`obtenerPorId`, `idsPorPlacaParcial`) son implementados por adaptadores; ningún caso importa otro. `ErrorAplicacion` vive en `application/errors`; `interfaces/http/errors` lo convierte a `ApiError` conservando código, mensaje, detalles y `datos`. Los servicios heredados mantienen `ApiError` hasta su corte.

ADR 002 (`openspec/decisions/002-modular-monolith.md`): «supera a ADR 001»; contexto; decisión A; vigencia de ADR 001 (controladores reales, `route.ts` de reexportación, 50 URL, original y respaldo intactos); consecuencias; estrategia B diferida; verificación. Actualizar `config/README.md` y `openspec/specs/README.md` en el corte 9.

Entrega: diez PR encadenados; 200–370 líneas por corte, límite 400; cortes 6 y 7 vigilados. Reversión: restaurar tipos y borrar archivos nuevos, sin SQL, credenciales ni rutas.

## Amenazas

N/A: sin cambio de enrutamiento, shell, subprocesos, automatización VCS/PR, clasificación de ejecutables ni integración de procesos; `route.ts` byte-estables.

## Pregunta abierta

- [ ] Confirmación del propietario: ADR 002 y PR encadenados.
