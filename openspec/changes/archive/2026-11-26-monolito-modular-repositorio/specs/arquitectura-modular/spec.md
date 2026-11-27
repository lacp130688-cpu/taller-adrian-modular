# Delta de `arquitectura-modular`

`DEBE`=MUST, `NO DEBE`=MUST NOT (RFC 2119). `AM-nn`: ID estables; `Origen`: propuesta.

## ADDED Requirements

### Requirement: AM-01 — Contrato HTTP congelado

Las 50 URL, métodos, códigos y envolturas DEBEN ser byte-estables por corte; `route.ts` y controladores NO DEBEN moverse ni cambiar su salida. (Origen: §Alcance/Excluido, §Criterios)

#### Scenario: Comparación antes y después
- GIVEN una respuesta de referencia
- WHEN se repite tras un corte
- THEN código, cuerpo y envoltura son idénticos

### Requirement: AM-02 — Errores, autorización y propiedad

Autenticación, roles, propiedad y errores DEBEN permanecer idénticos; `estado`/`rango` quedan fuera. Los errores propios DEBEN mapearse a `ApiError` en `src/interfaces/http`. (Origen: §Intención, §Excluido, §Riesgos)

#### Scenario: Error tras la migración
- GIVEN petición no autorizada y error propio
- WHEN pasa por la rebanada
- THEN código, cuerpo y mensaje son iguales

### Requirement: AM-03 — Puertos sin cambio funcional

Puertos y adaptadores NO DEBEN alterar ningún resultado observable frente al servicio concreto anterior. (Origen: §Intención, §Enfoque)

#### Scenario: Doble frente a adaptador
- GIVEN el mismo caso de uso con doble y con adaptador
- WHEN reciben idéntica entrada
- THEN producen la misma salida y efectos

### Requirement: AM-04 — Regla de dependencias y su aplicación

`domain`: contratos; `application`: puertos y dominio; `infrastructure`: Supabase/`Models/*`; `interfaces/http`: frontera HTTP; `src/app`: reexporta. Dominio y aplicación NO DEBEN importar `next`, `@supabase/`, `@/lib/`, `@/Models/`, `@/Core/`, `node:` ni `process.env`. DEBE verificarse con `dependencias-capas.test.ts` (`npm run test:api`) y `no-restricted-imports` de ESLint. (Origen: §Enfoque; corte 0)

#### Scenario: Importación prohibida
- GIVEN `import` de `@/Models/*` en `src/domain/**`
- WHEN se ejecutan `npm run test:api` y `npm run lint`
- THEN ambas fallan

### Requirement: AM-05 — Dominio contractual y adaptadores

`domain` DEBE contener solo contratos y tipos, sin entidades nuevas ni extracción de servicios; las reglas `LIKE` y de normalización siguen en servicios. Los adaptadores DEBEN delegar en `Models/*`, sin SQL, RLS, credenciales ni despliegue. (Origen: §Enfoque, §Excluido)

#### Scenario: Adaptador de `cliente`
- GIVEN un archivo de dominio y `SupabaseClienteRepository`
- WHEN se inspeccionan
- THEN el dominio declara tipos y el adaptador delega

### Requirement: AM-06 — Estrategia A sin rebase

Las capas nuevas DEBEN ir en `app/src/` junto a `src/app`, con cinco alias antes de `@/lib/*`; sin rebase de `@/`, sin mover la raíz ni crear `openspec/config.yaml`. (Origen: §Alcance, §Enfoque; corte 0)

#### Scenario: Resolución de alias
- GIVEN los cinco alias agregados
- WHEN se ejecuta `tsc --noEmit`
- THEN resuelven sin mover `package.json`

### Requirement: AM-07 — Diez cortes reversibles

Los cortes DEBEN ser reversibles: `cliente` primero; nueve rebanadas (`cliente`, `auth/usuario`, `vehiculo`, `horario-bloqueado`, `repuesto`, `inventario`, `cita`, `servicio`, `comentario`); `repuesto` e `inventario` juntos; ADR 002 al cierre. (Origen: §Alcance, §Cortes)

#### Scenario: Reversión del corte 1
- GIVEN el corte 1
- WHEN se revierte
- THEN vuelve el constructor concreto

### Requirement: AM-08 — Contrato por rebanada

Cada rebanada DEBE incluir puerto, adaptador, caso de uso y prueba con `satisfies`; `as unknown as` DEBE retirarse por rebanada. (Origen: §Enfoque, §Riesgos)

#### Scenario: Contrato de `cliente`
- GIVEN la prueba de contrato del puerto
- WHEN se sustituye el doble por el adaptador
- THEN la firma coincide sin coerción

### Requirement: AM-09 — Ciclo `cita`/`servicio`

Vistas de lectura (`LecturaServiciosPort`, `LecturaCitasPort`, `LecturaBloqueosPort`, `LecturaVehiculosPort`) DEBEN romper el ciclo `cita`/`servicio`, sin importar casos de uso ajenos. (Origen: §Intención, §Riesgos; cortes 6-7)

#### Scenario: Orden de servicio desde una cita
- GIVEN una regla de agenda de `cita`
- WHEN consulta datos de `servicio`
- THEN usa la vista, no el caso de uso

### Requirement: AM-10 — Criterios de verificación

Cada corte DEBE pasar `tsc --noEmit`, `npm run test:api`, `npm test` y `npm run build` sin introducir fallos nuevos respecto de la base registrada: 23 fallos de `test:api` y 952 errores de `npm run lint` preexistentes en `main`. El número de pruebas en verde DEBE aumentar o mantenerse, nunca disminuir. El rechazo de importaciones prohibidas DEBE permanecer activo. (Origen: §Criterios; decisión del propietario tras el corte 0)

#### Scenario: Cierre del corte 9
- GIVEN todos los cortes
- WHEN se ejecutan los cuatro comandos
- THEN no aparecen fallos nuevos, las 50 URL no cambian y el guard de arquitectura sigue activo
