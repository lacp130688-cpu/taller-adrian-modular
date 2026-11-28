# Marcadores de Storage

**`src/` es la raíz del proyecto y usa un monolito modular por capas según ADR 002 (`openspec/decisions/002-modular-monolith.md`).** Los Cloudflare Workers no tienen sistema de archivos escribible, por lo que `logs/` y `sessions/` son marcadores lógicos, no almacenamiento en tiempo de ejecución; `cache/` guarda además el build info incremental de TypeScript. La persistencia real de archivos la gestiona Supabase Storage mediante `infrastructure/persistence/storage.repository.ts`.

| Carpeta del diagrama | Ubicación real |
|----------------|---------------|
| `Models/` | `infrastructure/persistence/` — acceso a repositorios de Supabase Storage. |
| `routes/` | `app/api/**/route.ts` — 50 adaptadores delgados, el equivalente técnico de `routes/web.php`. |
| `Views/` | `Views/` — View Worker estático de 97 archivos rastreados, no páginas React. Derivado del frontend original; 8 assets sin referencias eliminados, 4 botones simetrizados, ids/etiquetas/hooks sin cambios; paridad verificada por pruebas y build. |
| `storage/` | `storage/` — esta carpeta, sin cambios. |

## Ruta rápida

1. Use Supabase Storage para los binarios cargados.
2. Conserve `logs/` y `sessions/` como marcadores de estructura; `cache/` contiene el build info de TypeScript.
3. No escriba datos de ejecución de la app en estos directorios.

## Detalles

| Ruta | Estado | Propósito en este diseño |
|------|--------|------------------------|
| `storage/logs/.gitkeep` | Marcador | Reservado para una futura convención de registros; ningún worker escribe aquí. |
| `storage/cache/tsconfig.tsbuildinfo` | Build info | Generado por la compilación incremental de TypeScript; convive con `storage/cache/.gitkeep` y no es almacenamiento de la app. |
| `storage/sessions/.gitkeep` | Marcador | Los JWT se envían en la cabecera `Authorization`; aquí no se almacenan sesiones de servidor. |

## Lista de comprobación

- [ ] `logs/` y `sessions/` contienen solo `.gitkeep`; `cache/` contiene además `tsconfig.tsbuildinfo`.
- [ ] No se colocan aquí secretos ni datos de ejecución de la app.

## Paso siguiente

Consulte `database/README.md` para los datos persistentes y `openspec/diagrams/deployment.md` para las restricciones de los Workers.
