# Notas sobre funcionalidades implementadas

Estas notas describen comportamientos que ya existen en el código. La arquitectura vigente es el monolito modular por funcionalidades (Vertical Slice) descrito en `../../ARCHITECTURE.md` y los ADR 002/003.

Los controladores viven en `modules/*/interfaces/http/controllers/`, los casos de uso en `modules/*/application/use-cases/`, y `app/api/**/route.ts` contiene adaptadores finos con contrato congelado. `Views/` es el frontend estático servido por Cloudflare Assets Worker.

## Ruta rápida

1. Rastree una funcionalidad desde el controlador hasta el puerto y el caso de uso.
2. Use `openspec/api/endpoints.md` para las 50 rutas y sus métodos.
3. Use `openspec/database/schema.md` para las entidades implicadas.

## Detalles

| Funcionalidad | Evidencia existente | Resumen |
|---------------|---------------------|---------|
| Confirmación de citas | `api-citas-id-confirmar.controller.ts`, `api-mis-citas-id-confirmar.controller.ts`, `CitaService.confirmar` / `confirmarDeCliente` | Las rutas de administrador y de cliente confirman una cita existente mediante el servicio. |
| Protección contra fechas futuras | `CitaService`, `ServicioService`, `HorarioBloqueadoService` | Se rechazan la asistencia a una cita con fecha futura y la conclusión de una orden de servicio con fecha futura; los bloqueos de agenda requieren una fecha actual o futura. |
| Bloqueo de disponibilidad | `api-citas-disponibilidad.controller.ts`, `api-horarios-bloqueados.controller.ts`, `api-horarios-bloqueados-abastecimiento.controller.ts` | Las franjas libres de un día se calculan a partir de las citas y las horas bloqueadas existentes; los endpoints de administración gestionan los bloqueos y los recordatorios de abastecimiento. |
| Avisos | `api-citas-alertas.controller.ts`, `api-comentarios.controller.ts`, `ComentarioService` | Las alertas de citas están disponibles para los administradores; los comentarios de clientes son de lectura pública, con creación autenticada y eliminación por parte del administrador. |

## Lista de verificación

- [ ] Cada funcionalidad tiene una referencia a un controlador, un puerto o un servicio.
- [ ] No se añadió comportamiento nuevo durante refactors arquitectónicos.
- [ ] Las respuestas HTTP mantienen el contrato esperado y las guardas de dependencias permanecen activas.

## Siguiente paso

Consulte `openspec/requirements/functional.md` para los requisitos y `openspec/decisions/002-modular-monolith.md` para la decisión de arquitectura vigente.
