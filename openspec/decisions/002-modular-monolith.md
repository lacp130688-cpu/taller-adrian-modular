# ADR 002: Monolito modular por capas en `app/`

**Estado:** Aceptado. Esta decisión supera a ADR 001 a partir del corte 9.

La estructura de primer nivel pasa a ser un monolito modular: las capas `domain`, `application`, `infrastructure` e `interfaces` viven en `app/src/`, junto al enrutador de Next.js. ADR 001 permanece vigente en todo lo que no contradice esta decisión.

## Ruta rápida

1. Resolver una funcionalidad desde el controlador hasta el puerto y el caso de uso.
2. Mantener los 50 adaptadores `app/src/app/api/**/route.ts` y sus respuestas byte-estables.
3. Verificar con `npm run test:api`, `npm test`, `tsc --noEmit` y `npm run build`.

## Contexto

La reestructuración MVC entregó controladores, modelos y servicios reales en la raíz de `app/`. Con diez rebanadas de dominio aparecieron dos problemas que ADR 001 no cubría: dependencias entre servicios (el ciclo `cita`↔`servicio`) y contratos imposibles de verificar sin acoplarlos a Supabase o a Next.js. La api pública, en cambio, debía permanecer congelada.

## Decisión

Adoptar la estrategia A: nuevas capas en `app/src/` con cinco alias insertados antes de `@/lib/*` (`@/domain/*`, `@/application/*`, `@/infrastructure/*`, `@/interfaces/*`, `@/config/*`). No se rebasea `@/`, no se mueve la raíz del proyecto y no se crea `openspec/config.yaml`.

| Capa | Responsabilidad |
|------|-----------------|
| `src/domain/` | Contratos y tipos propios; sin framework, Supabase, `@/lib/*`, `node:` ni `process.env`. |
| `src/application/` | Puertos y casos de uso delgados; sin casos de uso ajenos ni errores HTTP. |
| `src/infrastructure/` | Adaptadores que delegan en `Models/*`; sin SQL, RLS ni credenciales. |
| `src/interfaces/http/` | Fachadas delgadas, mapa de errores y frontera HTTP. |
| `src/config/` | `env.ts`, fachada tipada sobre las lecturas existentes. |

Los servicios heredados conservan su API y sus reglas: reciben puertos y delegan una operación en un caso de uso. Los controladores reales siguen en `app/Controllers/`.

## Vigencia de ADR 001

ADR 001 (`openspec/decisions/001-use-mvc.md`) conserva todo lo que sigue siendo cierto y no se contradice con esta decisión:

| Elemento | Estado |
|----------|--------|
| Controladores como código real de solicitud/respuesta | Vigente. |
| `route.ts` como reexportaciones delgadas | Vigente; no se mueven. |
| 50 URL, métodos, códigos y envolturas | Vigentes y byte-estables. |
| Proyecto original y respaldo sin modificaciones | Vigentes; solo se leyó `taller-adrian` y `respaldo`. |
| Alias explícitos para importaciones heredadas `@/lib/*` | Vigentes, ahora con cinco alias nuevos delante. |
| View Worker estático en `app/Views/` | Vigente, derivado del frontend original. |

Queda sin vigencia únicamente la afirmación de que `src/` contiene solo el enrutador y `middleware.ts`: ahora también aloja las cuatro capas y `config/`.

## Consecuencias

- `satisfies` sobre los repositorios concretos detecta deriva de contrato sin `as unknown as`.
- Las vistas de lectura rompen el ciclo `cita`↔`servicio` sin importar casos de uso ajenos.
- `ErrorAplicacion` vive en `application`; `interfaces/http` lo convierte a `ApiError` conservando código, mensaje, detalles y `datos`. Los servicios heredados mantienen `ApiError` hasta su propio corte.
- El guard de arquitectura y `no-restricted-imports` rechazan importaciones prohibidas en `domain/` y `application/`.

## Estrategia B diferida

Mover físicamente los manejadores a `Controllers/` y eliminar `app/src/app/api/**` sigue descartado: rompería las 50 URL y obligaría a rebasear toda la cadena de herramientas. Queda registrada como opción diferida, no descartada por principio.

## Lista de comprobación

- [x] ADR 002 supera a ADR 001 y conserva lo que sigue vigente.
- [x] `route.ts` y las 50 respuestas permanecen byte-estables.
- [x] `src/config/env.ts` creado sin cambiar nombre, valor ni credencial.
- [x] `config/README.md` y `openspec/specs/README.md` actualizados.

## Siguiente paso

Ejecutar `sdd-verify` sobre los diez cortes y consultar `app/openspec/diagrams/architecture.md` para el mapa de capas resultante.
