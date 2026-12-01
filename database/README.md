# Base de datos

La fuente de verdad del esquema sigue siendo `database/migrations/`. La arquitectura vigente es el monolito modular descrito en `../ARCHITECTURE.md`. Esta carpeta documenta las fuentes de esquema, funciones, scripts y marcadores de base de datos.

| Carpeta del diagrama | Ubicación real |
|----------------|---------------|
| Acceso a datos | `infrastructure/persistence/` y `modules/*/infrastructure/persistence/` | Repositorios y persistencia; tipos de fila en `infrastructure/core/supabase/types.ts`. |
| Adaptadores HTTP | `app/api/**/route.ts` | 50 adaptadores finos; contrato congelado. |
| Frontend | `Views/` | Frontend estático servido por Cloudflare Assets Worker. |
| Base de datos | `database/` | Migraciones, funciones, scripts y documentación. |

## Ruta rápida

1. Consulte `database/migrations/` para los cambios de esquema.
2. Use `database/scripts/` para el aprovisionamiento; no queda SQL de siembra puntual en esta copia.
3. No mueva archivos de migración, función ni script.

## Detalles

| Elemento | Ubicación | Regla |
|------|----------|------|
| Migraciones | `database/migrations/` | No se modificaron en esta reestructuración. |
| Edge Functions | `database/functions/` | No se modificaron en esta reestructuración. |
| Scripts de Supabase | `database/scripts/` | No se modificaron en esta reestructuración. |
| Acceso a repositorios | `infrastructure/persistence/` y `modules/*/infrastructure/repositories/` | PostgREST mediante `supabase-js`. |
| `database/seeders/` | Esta carpeta | Marcador estructural con solo `.gitkeep`. |

## Lista de comprobación

- [ ] No se movió ningún archivo de migración, función ni script; el SQL de siembra puntual se eliminó solo de esta copia.
- [ ] Los tipos de fila están en `infrastructure/core/supabase/types.ts` y los contratos de dominio en `domain/` y `modules/*/domain/`.

## Paso siguiente

Consulte `openspec/database/schema.md` para el resumen de entidades derivado de los nombres de los repositorios.
