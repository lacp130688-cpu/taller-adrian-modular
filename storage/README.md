# Marcadores de Storage

**Las capas MVC son la estructura de primer nivel en `app/`; `src/` es solo el adaptador del framework Next.js.** Los Cloudflare Workers no tienen sistema de archivos escribible, por lo que `logs/`, `cache/` y `sessions/` son marcadores lógicos, no almacenamiento en tiempo de ejecución. La persistencia real de archivos la gestiona Supabase Storage mediante `app/Models/storage.repository.ts`.

| Carpeta del diagrama | Ubicación real |
|----------------|---------------|
| `Models/` | `app/Models/` — acceso a repositorios de Supabase Storage. |
| `routes/` | `app/src/app/api/**/route.ts` — el enrutador de Next.js, el equivalente técnico de `routes/web.php`. |
| `Views/` | `app/Views/` — View Worker estático de 56 archivos, no páginas React. Derivado del frontend original; 8 assets sin referencias eliminados, 4 botones simetrizados, ids/etiquetas/hooks sin cambios; paridad verificada por pruebas y build. |
| `storage/` | `app/storage/` — esta carpeta, sin cambios. |

## Ruta rápida

1. Use Supabase Storage para los binarios cargados.
2. Conserve estos directorios solo como marcadores de estructura.
3. No escriba datos de ejecución en ellos.

## Detalles

| Ruta | Estado | Propósito en este diseño |
|------|--------|------------------------|
| `app/storage/logs/.gitkeep` | Marcador | Reservado para una futura convención de registros; ningún worker escribe aquí. |
| `app/storage/cache/.gitkeep` | Marcador | Reservado para una futura convención de caché; ningún worker escribe aquí. |
| `app/storage/sessions/.gitkeep` | Marcador | Los JWT se envían en la cabecera `Authorization`; aquí no se almacenan sesiones de servidor. |

## Lista de comprobación

- [ ] Cada subdirectorio contiene solo `.gitkeep`.
- [ ] No se colocan aquí secretos ni archivos de ejecución.

## Paso siguiente

Consulte `app/database/README.md` para los datos persistentes y `app/openspec/diagrams/deployment.md` para las restricciones de los Workers.
