# Base de datos

**Las capas MVC son la estructura de primer nivel en `app/`; `src/` es solo el adaptador del framework Next.js.** La fuente de verdad del esquema sigue siendo `app/database/migrations/`. Esta carpeta documenta dónde viven las fuentes del esquema y conserva un marcador vacío `seeders/`; los archivos SQL de siembra puntuales que antes estaban en la raíz de `app/` se eliminaron de esta copia.

| Carpeta del diagrama | Ubicación real |
|----------------|---------------|
| `Models/` | `app/Models/` — acceso a repositorios y tipos de fila. |
| `routes/` | `app/src/app/api/**/route.ts` — el enrutador de Next.js, el equivalente técnico de `routes/web.php`. |
| `Views/` | `app/Views/` — View Worker estático de 56 archivos, no páginas React. Derivado del frontend original; 8 assets sin referencias eliminados, 4 botones simetrizados, ids/etiquetas/hooks sin cambios; paridad verificada por pruebas y build. |
| `database/` | `app/database/` — esta carpeta, sin cambios. |

## Ruta rápida

1. Consulte `app/database/migrations/` para los cambios de esquema.
2. Use `app/database/scripts/` para el aprovisionamiento; no queda SQL de siembra puntual en esta copia.
3. No mueva archivos de migración, función ni script.

## Detalles

| Elemento | Ubicación | Regla |
|------|----------|------|
| Migraciones | `app/database/migrations/` | No se modificaron en esta reestructuración. |
| Edge Functions | `app/database/functions/` | No se modificaron en esta reestructuración. |
| Scripts de Supabase | `app/database/scripts/` | No se modificaron en esta reestructuración. |
| Acceso a repositorios | `app/Models/` | PostgREST mediante `supabase-js`. |
| `app/database/seeders/` | Esta carpeta | Marcador estructural con solo `.gitkeep`. |

## Lista de comprobación

- [ ] No se movió ningún archivo de migración, función ni script; el SQL de siembra puntual se eliminó solo de esta copia.
- [ ] Los tipos de fila siguen en `app/Core/supabase/types.ts`.

## Paso siguiente

Consulte `app/openspec/database/schema.md` para el resumen de entidades derivado de los nombres de los repositorios.
