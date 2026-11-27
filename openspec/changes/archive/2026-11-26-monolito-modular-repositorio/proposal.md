# Propuesta: monolito modular con repositorio en `app/`

## Intención

Nueve servicios de 190–1235 líneas, 84 `getSupabaseAdmin()`, 66 `as unknown as` y el ciclo `CitaService`↔`ServicioService`; ADR 001 contradice `config/README.md`. Resultado: puertos verificables, cero cambio funcional.

## Alcance

### Incluido

- Capas en `app/src/` junto a `src/app/`; B diferida.
- Diez cortes; `cliente` primero; 9 rebanadas: `cliente`, `auth/usuario`, `vehiculo`, `horario-bloqueado`, `repuesto`, `inventario`, `cita`, `servicio`, `comentario`.
- Puertos `Port`, adaptadores `Supabase`, casos de uso; `ApiError` en HTTP.
- ADR 002 supera al 001; actualizar `config/README.md` y `openspec/specs/README.md`.

### Excluido

- Fugas de `estado`/`rango`: cambio aparte.
- Sin mover raíz a `src/` ni rebasear `@/` o herramientas.
- Sin SQL/RLS, credenciales, despliegue ni cambios de API.
- Sin mover `route.ts`, crear entidades ni extraer servicios.

## Capacidades

### Nuevas

- Ninguna.

### Modificadas

- Ninguna: API congelada.

## Enfoque

Cinco alias antes de `@/lib/*`; prueba `dependencias-capas.test.ts` y `no-restricted-imports`. `domain/`: contratos/tipos, sin framework, Supabase, `@/lib/*`, `node:`, `process.env` ni infraestructura; reglas en servicios. `application/`: puertos, sin casos ajenos; `infrastructure/`: delega en `Models/*`; `interfaces/http/`: controladores. Rebanada: contrato rojo, `satisfies`, adaptador y retiro de `as unknown as`.

## Cortes y reversión

| Corte | Cambio | Reversión |
|-------|--------|-----------|
| 0 | Alias/prueba/ESLint/ADR 002 | Sin código de ejecución |
| 1 `cliente` | Puerto/adaptador/caso de uso | Borrar; restaurar constructor |
| 2 `auth/usuario` | Puertos de token, cuenta, revocación | Restaurar importaciones |
| 3 `vehiculo` | Puertos de vehículo y fotos | Restaurar tipo concreto |
| 4 `horario-bloqueado` | Puerto y `LecturaBloqueosPort` | Restaurar constructor |
| 5 `repuesto`/`inventario` | Puertos de catálogo y stock | Revertir juntos |
| 6 `cita` | Puerto y vistas de agenda | Restaurar 4 parámetros; borrar vistas |
| 7 `servicio` | Puerto de órdenes y consumos | Restaurar 5 parámetros |
| 8 `comentario` | Puerto y vista de citas atendidas | Restaurar constructor |
| 9 Cierre | Fachadas, `env.ts`, ADR 002 | Revertir; `route.ts` intactos |

Revertir ese corte y sus pruebas; sin SQL ni rutas físicas.

## Riesgos

| Riesgo | Mitigación |
|--------|------------|
| Supabase compartido | Sin SQL/credenciales; dobles |
| Ciclo `cita`↔`servicio` | Vistas de lectura, sin importaciones cruzadas |
| `ApiError` en `Core/errors` | Errores propios mapeados en HTTP |
| Deriva de contratos | `satisfies` y retiro de coerces |
| 400 líneas por PR | Diez PR encadenados; cortes 6 y 7 |

## Dependencias

Requiere confirmación del propietario (ADR 002, PR encadenados); no crear `openspec/config.yaml`.

## Criterios de éxito

- [ ] 50 URL/métodos/códigos/envelopos byte-estables por corte.
- [ ] `tsc --noEmit`, `npm run test:api`, `npm test`, `npm run build` sin fallos nuevos frente a la base registrada (23 fallos de `test:api` y 952 errores de `npm run lint` preexistentes en `main`); el total de pruebas en verde no disminuye.
- [ ] Arquitectura rechaza importaciones prohibidas en `domain/`/`application/`.
- [ ] Cada rebanada: puerto, adaptador, caso de uso, prueba de contrato.

## Proposal question round

Supuestos:

1. ADR 001 histórico, superado por ADR 002.
2. `src/config/env.ts` en el corte 9.
3. `as unknown as` retirado por rebanada.
4. Diez cortes encadenados antes de aplicar.

## Review Workload Forecast

68–81 archivos; 2.550–3.210 líneas; 200–370 por corte.

```text
Decision needed before apply: Yes
Chained PRs recommended: Yes
400-line budget risk: High
```
