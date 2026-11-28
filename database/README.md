# Base de datos

**`src/` es la raíz del proyecto y usa un monolito modular por capas según ADR 002 (`openspec/decisions/002-modular-monolith.md`).** La fuente de verdad del esquema sigue siendo `database/migrations/`. Esta carpeta documenta dónde viven las fuentes del esquema y conserva un marcador vacío `seeders/`; los archivos SQL de siembra puntuales que antes estaban en la raíz del proyecto se eliminaron de esta copia.

| Carpeta del diagrama | Ubicación real |
|----------------|---------------|
| `Models/` | `infrastructure/persistence/` — acceso a repositorios; tipos de fila en `infrastructure/core/supabase/types.ts` y entidades en `domain/` y `modules/*/domain/`. |
| `routes/` | `app/api/**/route.ts` — 50 adaptadores delgados, el equivalente técnico de `routes/web.php`. |
| `Views/` | `Views/` — View Worker estático de 97 archivos rastreados, no páginas React. Derivado del frontend original; 8 assets sin referencias eliminados, 4 botones simetrizados, ids/etiquetas/hooks sin cambios; paridad verificada por pruebas y build. |
| `database/` | `database/` — esta carpeta, sin cambios. |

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
