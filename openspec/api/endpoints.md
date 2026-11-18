# Resumen del contrato de API

**Las capas MVC son la estructura de primer nivel en `app/`; `src/` es solo el adaptador del framework Next.js.** Cincuenta endpoints se agrupan a continuación por recurso. Cada ruta cuenta con un adaptador delgado `route.ts` en `app/src/app/api/**` y un controlador en `app/Controllers/`. El mapa de endpoints a controladores al final reemplaza la carpeta `app/routes/` eliminada.

| Carpeta del diagrama | Ubicación real |
|----------------------|----------------|
| `Controllers/` | `app/Controllers/` — 50 manejadores reales. |
| `routes/` | `app/src/app/api/**/route.ts` — el enrutador de Next.js, el equivalente técnico de `routes/web.php`. |
| `Views/` | `app/Views/` — View Worker estático de 56 archivos, no páginas React; derivado del frontend original; 8 recursos sin referencias eliminados, 4 botones simetrizados, ids/etiquetas/hooks sin cambios; paridad verificada mediante pruebas y compilación. |
| `src/` | `app/src/` — solo `app/` y `middleware.ts`. |

## Ruta rápida

1. Ubique el grupo de recursos y su conjunto de métodos.
2. Use el mapa de endpoints a controladores para localizar el manejador real.
3. Espere la envoltura de respuesta compartida que se describe a continuación.

## Detalles

| Grupo | Endpoints | Métodos del grupo |
|-------|-----------|-------------------|
| auth | 6 | POST login, register, logout, forgot-password, bootstrap-admin; GET me. |
| citas | 8 | Colección GET/POST; elemento GET/PATCH/DELETE; confirmar, estado, pdf, alertas, conteo, disponibilidad. |
| clientes | 4 | Colección GET/POST; elemento GET/PATCH/DELETE; me GET/PATCH. |
| comentarios | 2 | Colección GET/POST; elemento DELETE. |
| consumos | 1 | Elemento PATCH/DELETE. |
| horarios-bloqueados | 4 | Colección GET/POST; elemento GET/PATCH/DELETE; conflictos GET; abastecimiento GET/POST. |
| inventario | 5 | Colección GET; entradas POST; salidas POST; movimientos GET; elemento de stock GET. |
| mis-citas | 3 | Colección GET/POST; elemento GET/PATCH/DELETE; confirmar POST. |
| mis-vehiculos | 3 | Colección GET/POST; elemento GET/PATCH/DELETE; historial GET. |
| repuestos | 3 | Colección GET/POST; elemento GET/PATCH/DELETE; movimientos GET. |
| servicios | 7 | Colección GET/POST; elemento GET/PATCH/DELETE; concluir, reabrir, recibo, costo; consumos GET/POST. |
| vehiculos | 4 | Colección GET/POST; elemento GET/PATCH/DELETE; foto POST/DELETE; historial GET. |

Envolturas de respuesta, según `README.md`:

| Resultado | Forma |
|-----------|-------|
| Éxito | `{ success, data, message }` |
| Error | `{ success, error: { code, message, details } }` |

La autenticación utiliza un JWT en la cabecera `Authorization`. `app/src/middleware.ts` reexporta el middleware de CORS y de limitación de velocidad por ventana fija de `app/Middleware/middleware.ts`, que se ejecuta antes del despacho.

## Mapa de endpoints a controladores

Derivado de las exportaciones actuales de `app/src/app/api/**/route.ts`. `[id]` es un segmento dinámico de Next.js. Hay 50 adaptadores y 50 controladores.

| Controlador | Endpoint | Métodos |
|---|---|---|
| `app/Controllers/api-auth-bootstrap-admin.controller.ts` | `/api/auth/bootstrap-admin` | POST |
| `app/Controllers/api-auth-forgot-password.controller.ts` | `/api/auth/forgot-password` | POST |
| `app/Controllers/api-auth-login.controller.ts` | `/api/auth/login` | POST |
| `app/Controllers/api-auth-logout.controller.ts` | `/api/auth/logout` | POST |
| `app/Controllers/api-auth-me.controller.ts` | `/api/auth/me` | GET |
| `app/Controllers/api-auth-register.controller.ts` | `/api/auth/register` | POST |
| `app/Controllers/api-citas-id-confirmar.controller.ts` | `/api/citas/[id]/confirmar` | POST |
| `app/Controllers/api-citas-id-estado.controller.ts` | `/api/citas/[id]/estado` | POST |
| `app/Controllers/api-citas-id-pdf.controller.ts` | `/api/citas/[id]/pdf` | GET |
| `app/Controllers/api-citas-id.controller.ts` | `/api/citas/[id]` | GET, PATCH, DELETE |
| `app/Controllers/api-citas-alertas.controller.ts` | `/api/citas/alertas` | GET |
| `app/Controllers/api-citas-conteo.controller.ts` | `/api/citas/conteo` | GET |
| `app/Controllers/api-citas-disponibilidad.controller.ts` | `/api/citas/disponibilidad` | GET |
| `app/Controllers/api-citas.controller.ts` | `/api/citas` | GET, POST |
| `app/Controllers/api-clientes-id-historial.controller.ts` | `/api/clientes/[id]/historial` | GET |
| `app/Controllers/api-clientes-id.controller.ts` | `/api/clientes/[id]` | GET, PATCH, DELETE |
| `app/Controllers/api-clientes-me.controller.ts` | `/api/clientes/me` | GET, PATCH |
| `app/Controllers/api-clientes.controller.ts` | `/api/clientes` | GET, POST |
| `app/Controllers/api-comentarios-id.controller.ts` | `/api/comentarios/[id]` | DELETE |
| `app/Controllers/api-comentarios.controller.ts` | `/api/comentarios` | GET, POST |
| `app/Controllers/api-consumos-id.controller.ts` | `/api/consumos/[id]` | PATCH, DELETE |
| `app/Controllers/api-horarios-bloqueados-id.controller.ts` | `/api/horarios-bloqueados/[id]` | GET, PATCH, DELETE |
| `app/Controllers/api-horarios-bloqueados-abastecimiento.controller.ts` | `/api/horarios-bloqueados/abastecimiento` | GET, POST |
| `app/Controllers/api-horarios-bloqueados-conflictos.controller.ts` | `/api/horarios-bloqueados/conflictos` | GET |
| `app/Controllers/api-horarios-bloqueados.controller.ts` | `/api/horarios-bloqueados` | GET, POST |
| `app/Controllers/api-inventario-entradas.controller.ts` | `/api/inventario/entradas` | POST |
| `app/Controllers/api-inventario-movimientos.controller.ts` | `/api/inventario/movimientos` | GET |
| `app/Controllers/api-inventario.controller.ts` | `/api/inventario` | GET |
| `app/Controllers/api-inventario-salidas.controller.ts` | `/api/inventario/salidas` | POST |
| `app/Controllers/api-inventario-stock-id.controller.ts` | `/api/inventario/stock/[id]` | GET |
| `app/Controllers/api-mis-citas-id-confirmar.controller.ts` | `/api/mis-citas/[id]/confirmar` | POST |
| `app/Controllers/api-mis-citas-id.controller.ts` | `/api/mis-citas/[id]` | GET, PATCH, DELETE |
| `app/Controllers/api-mis-citas.controller.ts` | `/api/mis-citas` | GET, POST |
| `app/Controllers/api-mis-vehiculos-id-historial.controller.ts` | `/api/mis-vehiculos/[id]/historial` | GET |
| `app/Controllers/api-mis-vehiculos-id.controller.ts` | `/api/mis-vehiculos/[id]` | GET, PATCH, DELETE |
| `app/Controllers/api-mis-vehiculos.controller.ts` | `/api/mis-vehiculos` | GET, POST |
| `app/Controllers/api-repuestos-id-movimientos.controller.ts` | `/api/repuestos/[id]/movimientos` | GET |
| `app/Controllers/api-repuestos-id.controller.ts` | `/api/repuestos/[id]` | GET, PATCH, DELETE |
| `app/Controllers/api-repuestos.controller.ts` | `/api/repuestos` | GET, POST |
| `app/Controllers/api-servicios-id-concluir.controller.ts` | `/api/servicios/[id]/concluir` | POST |
| `app/Controllers/api-servicios-id-consumos.controller.ts` | `/api/servicios/[id]/consumos` | GET, POST |
| `app/Controllers/api-servicios-id-costo.controller.ts` | `/api/servicios/[id]/costo` | GET |
| `app/Controllers/api-servicios-id-reabrir.controller.ts` | `/api/servicios/[id]/reabrir` | POST |
| `app/Controllers/api-servicios-id-recibo.controller.ts` | `/api/servicios/[id]/recibo` | GET |
| `app/Controllers/api-servicios-id.controller.ts` | `/api/servicios/[id]` | GET, PATCH, DELETE |
| `app/Controllers/api-servicios.controller.ts` | `/api/servicios` | GET, POST |
| `app/Controllers/api-vehiculos-id-foto.controller.ts` | `/api/vehiculos/[id]/foto` | POST, DELETE |
| `app/Controllers/api-vehiculos-id-historial.controller.ts` | `/api/vehiculos/[id]/historial` | GET |
| `app/Controllers/api-vehiculos-id.controller.ts` | `/api/vehiculos/[id]` | GET, PATCH, DELETE |
| `app/Controllers/api-vehiculos.controller.ts` | `/api/vehiculos` | GET, POST |

## Lista de verificación

- [ ] Los recuentos por grupo suman 50 endpoints.
- [ ] El mapa de endpoints a controladores tiene 50 filas y ningún nombre de controlador duplicado.
- [ ] Aquí no se documentan credenciales ni tokens.

## Siguiente paso

Consulte `app/openspec/specs/README.md` para conocer el comportamiento detrás de estos endpoints.
