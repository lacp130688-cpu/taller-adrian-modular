# Requisitos funcionales

**Las capas MVC son la estructura de primer nivel en `app/`; `src/` es solo el adaptador del framework Next.js.** Estos requisitos se derivan de endpoints y servicios que ya existen. Esta reestructuración no introduce ninguna funcionalidad nueva.

| Carpeta del diagrama | Ubicación real |
|----------------------|----------------|
| `Controllers/`, `Services/`, `Models/`, `Core/`, `Helpers/`, `Middleware/`, `Views/` | `app/<layer>/` (`Views/` es el View Worker estático de 56 archivos, derivado del frontend original; 8 recursos sin referencias eliminados, 4 botones simetrizados, ids/etiquetas/hooks sin cambios; paridad verificada mediante pruebas y compilación; no son páginas React) |
| `routes/` | `app/src/app/api/**/route.ts` — el enrutador de Next.js, el equivalente técnico de `routes/web.php` |
| `src/` | `app/src/` — solo `app/` y `middleware.ts` |

## Ruta rápida

1. Rastree cada requisito hasta su controlador o servicio de evidencia.
2. Use `app/openspec/api/endpoints.md` para las rutas públicas.
3. Use `app/openspec/specs/README.md` para las notas de comportamiento.

## Detalles

| ID | Requisito | Evidencia |
|----|-----------|-----------|
| FR-01 | Registrar, autenticar y cerrar la sesión de usuarios con acceso según el rol. | `api-auth-*`, utilidades de autenticación de Core. |
| FR-02 | Gestionar clientes y sus vehículos, incluido el autoservicio `/api/mis-*`. | `api-clientes*`, `api-vehiculos*`, `api-mis-vehiculos*`. |
| FR-03 | Crear, listar, actualizar y confirmar citas; exponer franjas libres por fecha. | `api-citas*`, `api-mis-citas*`, `CitaService`. |
| FR-04 | Gestionar órdenes de servicio, consumos, costos, cierre, reapertura y PDF de recibos. | `api-servicios*`, `api-consumos/[id]`, `ServicioService`, `ReciboPdfService`. |
| FR-05 | Gestionar repuestos, entradas, salidas y movimientos de inventario; derivar el stock del registro de movimientos. | `api-repuestos*`, `api-inventario*`, `InventarioService`. |
| FR-06 | Publicar comentarios de clientes y gestionarlos como administrador. | `api-comentarios*`, `ComentarioService`. |
| FR-07 | Bloquear horas de la agenda y gestionar recordatorios de abastecimiento. | `api-horarios-bloqueados*`, `HorarioBloqueadoService`. |
| FR-08 | Devolver una envoltura de éxito y error coherente para cada respuesta de la API. | `app/Helpers/utils/response.ts`, `app/Core/errors/error-handler.ts`. |
| FR-09 | Aplicar cabeceras CORS y una limitación de velocidad por ventana fija antes del despacho de la API. | `app/Middleware/middleware.ts`, `app/Core/rate-limit.ts`. |

## Lista de verificación

- [ ] Cada requisito se corresponde con código existente.
- [ ] Ningún requisito depende de los nombres de directorio heredados `frontend/`, `backend/` ni `Views/` en la raíz del repositorio.

## Siguiente paso

Consulte `app/openspec/changelog/CHANGELOG.md` para ver la entrada de la reestructuración.
