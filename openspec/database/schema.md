# Resumen de la base de datos

**Las capas MVC son la estructura de primer nivel en `app/`; `src/` es solo el adaptador del framework Next.js.** El esquema se define mediante las migraciones SQL de `app/database/migrations/`. Esta página resume las entidades únicamente por su nombre de repositorio y no repite las definiciones de columnas.

| Carpeta del diagrama | Ubicación real |
|----------------------|----------------|
| `Models/` | `app/Models/` — repositorios y contratos de dominio tipados. |
| `routes/` | `app/src/app/api/**/route.ts` — el enrutador de Next.js, el equivalente técnico de `routes/web.php`. |
| `Views/` | `app/Views/` — View Worker estático de 56 archivos, no páginas React; derivado del frontend original; 8 recursos sin referencias eliminados, 4 botones simetrizados, ids/etiquetas/hooks sin cambios; paridad verificada mediante pruebas y compilación. |
| `src/` | `app/src/` — solo `app/` y `middleware.ts`. |

## Ruta rápida

1. Abra una migración para consultar el DDL exacto.
2. Abra el repositorio correspondiente en `app/Models/` para el acceso a datos.
3. Use `README.md` como referencia de las tablas existentes.

## Detalles

| Repositorio | Área de entidad |
|-------------|-----------------|
| `cita.repository.ts` | Citas y sus estados. |
| `cliente.repository.ts` | Clientes y su vinculación con cuentas. |
| `comentario.repository.ts` | Avisos y calificaciones de clientes. |
| `horario-bloqueado.repository.ts` | Franjas de agenda bloqueadas. |
| `inventario.repository.ts` | Movimientos de inventario. |
| `repuesto.repository.ts` | Catálogo de repuestos y suministros. |
| `servicio.repository.ts` | Órdenes de servicio. |
| `storage.repository.ts` | Recursos de Supabase Storage y utilidades de URL pública. |
| `vehiculo.repository.ts` | Vehículos. |

Las utilidades compartidas de consulta están en `shared.ts`; las exportaciones agregadas están en `index.ts`. Los archivos SQL de siembra permanecen en la raíz del proyecto `app/` y no se movieron.

## Lista de verificación

- [ ] No se editó ninguna migración ni SQL de siembra.
- [ ] Los tipos de filas permanecen en `app/Core/supabase/types.ts`.

## Siguiente paso

Consulte `app/database/README.md` para conocer las ubicaciones de los archivos y el marcador de posición `seeders/`.
