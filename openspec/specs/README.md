# Implemented feature notes

**MVC layers are the top-level structure at `app/`; `src/` is only the Next.js framework adapter.** These notes describe behavior that already exists in the code. They are not new requirements. Controllers and services referenced below live in `app/Controllers/` and `app/Services/`; `app/src/app/` is the Next.js router (the technical equivalent of `routes/web.php`), and `app/Views/` is the 56-file static View Worker, derived from the original frontend; 8 unreferenced assets removed, 4 buttons symmetrized, ids/labels/hooks unchanged; parity verified by tests and build; not React pages.

## Quick path

1. Trace a feature through its controller and service.
2. Use `app/openspec/api/endpoints.md` for paths and methods.
3. Use `app/openspec/database/schema.md` for the entities involved.

## Details

| Feature | Existing evidence | Summary |
|---------|-------------------|---------|
| Appointment confirmation | `api-citas-id-confirmar.controller.ts`, `api-mis-citas-id-confirmar.controller.ts`, `CitaService.confirmar` / `confirmarDeCliente` | Admin and customer routes confirm an existing appointment through the service. |
| Future-date guard | `CitaService`, `ServicioService`, `HorarioBloqueadoService` | Attending a future-dated appointment and concluding a service order with a future date are rejected; agenda blocks require a current or future date. |
| Availability blocking | `api-citas-disponibilidad.controller.ts`, `api-horarios-bloqueados.controller.ts`, `api-horarios-bloqueados-abastecimiento.controller.ts` | A day's free slots are computed from existing appointments and blocked hours; admin endpoints manage blocks and supply reminders. |
| Notices | `api-citas-alertas.controller.ts`, `api-comentarios.controller.ts`, `ComentarioService` | Appointment alerts are available to admins; customer comments are public reads with authenticated creation and admin deletion. |

## Checklist

- [ ] Every feature has a controller or service reference.
- [ ] No behavior was added during the MVC restructure.

## Next step

Read `app/openspec/requirements/functional.md` for the requirement-level view.
