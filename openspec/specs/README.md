# Notas sobre funcionalidades implementadas

**`app/` es un monolito modular por capas según ADR 002 (`openspec/decisions/002-modular-monolith.md`), que supera a ADR 001 conservando lo vigente.** Estas notas describen comportamientos que ya existen en el código. No son requisitos nuevos. Los controladores y servicios mencionados a continuación están en `app/Controllers/` y `app/Services/`; ahora se accede a ellos mediante los contratos de `app/src/domain/`, los casos de uso de `app/src/application/`, los adaptadores de `app/src/infrastructure/` y las fachadas de `app/src/interfaces/http/`; `app/src/app/` es el enrutador de Next.js (el equivalente técnico de `routes/web.php`), y `app/Views/` es el View Worker estático derivado del frontend original; 8 recursos sin referencias eliminados, 4 botones simetrizados, ids/etiquetas/hooks sin cambios; paridad verificada mediante pruebas y compilación; no son páginas React.

## Ruta rápida

1. Rastree una funcionalidad desde el controlador hasta el puerto y el caso de uso.
2. Use `app/openspec/api/endpoints.md` para las 50 rutas y sus métodos.
3. Use `app/openspec/database/schema.md` para las entidades implicadas.

## Detalles

| Funcionalidad | Evidencia existente | Resumen |
|---------------|---------------------|---------|
| Confirmación de citas | `api-citas-id-confirmar.controller.ts`, `api-mis-citas-id-confirmar.controller.ts`, `CitaService.confirmar` / `confirmarDeCliente` | Las rutas de administrador y de cliente confirman una cita existente mediante el servicio. |
| Protección contra fechas futuras | `CitaService`, `ServicioService`, `HorarioBloqueadoService` | Se rechazan la asistencia a una cita con fecha futura y la conclusión de una orden de servicio con fecha futura; los bloqueos de agenda requieren una fecha actual o futura. |
| Bloqueo de disponibilidad | `api-citas-disponibilidad.controller.ts`, `api-horarios-bloqueados.controller.ts`, `api-horarios-bloqueados-abastecimiento.controller.ts` | Las franjas libres de un día se calculan a partir de las citas y las horas bloqueadas existentes; los endpoints de administración gestionan los bloqueos y los recordatorios de abastecimiento. |
| Avisos | `api-citas-alertas.controller.ts`, `api-comentarios.controller.ts`, `ComentarioService` | Las alertas de citas están disponibles para los administradores; los comentarios de clientes son de lectura pública, con creación autenticada y eliminación por parte del administrador. |

## Lista de verificación

- [ ] Cada funcionalidad tiene una referencia a un controlador, un puerto o un servicio.
- [ ] No se añadió ningún comportamiento durante la reestructuración MVC ni la modularización por capas.
- [ ] Las respuestas HTTP siguen siendo byte-estables y el guard de dependencias permanece activo.

## Siguiente paso

Consulte `app/openspec/requirements/functional.md` para los requisitos y `app/openspec/decisions/002-modular-monolith.md` para la decisión de arquitectura vigente.
