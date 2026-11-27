/**
 * Single entry point for request validation.
 *
 * Route handlers import from `@/lib/validations` instead of reaching into the
 * individual files, so schemas can be reorganised without touching every
 * endpoint.
 *
 * NOTE: `export type` is required (not plain `export`) for the inferred input
 * types because this project compiles with `isolatedModules: true`.
 */

// ---------------------------------------------------------------------------
// reglas (identificadores del taller: telefono y placa)
// ---------------------------------------------------------------------------
export {
  PLACA_MAX,
  PLACA_MENSAJE,
  PLACA_REGEX,
  TELEFONO_MENSAJE,
  TELEFONO_REGEX,
} from "./reglas";

// ---------------------------------------------------------------------------
// cliente
// ---------------------------------------------------------------------------
export { ClienteCreateSchema, ClienteUpdateSchema } from "@/cliente/infrastructure/helpers/validations/cliente.validation";
export type { ClienteCreateInput, ClienteUpdateInput } from "@/cliente/infrastructure/helpers/validations/cliente.validation";

// ---------------------------------------------------------------------------
// vehiculo
// ---------------------------------------------------------------------------
export { VehiculoCreateSchema, VehiculoUpdateSchema } from "@/vehiculo/infrastructure/helpers/validations/vehiculo.validation";
export type { VehiculoCreateInput, VehiculoUpdateInput } from "@/vehiculo/infrastructure/helpers/validations/vehiculo.validation";

// ---------------------------------------------------------------------------
// cita_mecanica
// ---------------------------------------------------------------------------
export {
  CitaMecanicaCreateSchema,
  CitaMecanicaUpdateSchema,
} from "@/cita/infrastructure/helpers/validations/cita.validation";
export type { CitaMecanicaCreateInput, CitaMecanicaUpdateInput } from "@/cita/infrastructure/helpers/validations/cita.validation";

// ---------------------------------------------------------------------------
// horario_bloqueado
// ---------------------------------------------------------------------------
export {
  AbastecimientoAtenderSchema,
  HorarioBloqueadoConflictosQuerySchema,
  HorarioBloqueadoCreateSchema,
  HorarioBloqueadoUpdateSchema,
} from "@/horario-bloqueado/infrastructure/helpers/validations/horario-bloqueado.validation";
export type {
  AbastecimientoAtenderInput,
  HorarioBloqueadoConflictosQuery,
  HorarioBloqueadoCreateInput,
  HorarioBloqueadoUpdateInput,
} from "@/horario-bloqueado/infrastructure/helpers/validations/horario-bloqueado.validation";

// ---------------------------------------------------------------------------
// servicio_mecanico
// ---------------------------------------------------------------------------
export {
  ServicioMecanicoCreateSchema,
  ServicioMecanicoUpdateSchema,
} from "@/servicio/infrastructure/helpers/validations/servicio.validation";
export type {
  ServicioMecanicoCreateInput,
  ServicioMecanicoUpdateInput,
} from "@/servicio/infrastructure/helpers/validations/servicio.validation";

// ---------------------------------------------------------------------------
// repuesto_insumo
// ---------------------------------------------------------------------------
export {
  RepuestoInsumoCreateSchema,
  RepuestoInsumoUpdateSchema,
} from "@/inventario/infrastructure/helpers/validations/repuesto.validation";
export type {
  RepuestoInsumoCreateInput,
  RepuestoInsumoUpdateInput,
} from "@/inventario/infrastructure/helpers/validations/repuesto.validation";

// ---------------------------------------------------------------------------
// movimiento_inventario
// ---------------------------------------------------------------------------
export {
  MovimientoInventarioCreateSchema,
  MovimientoInventarioUpdateSchema,
} from "@/inventario/infrastructure/helpers/validations/inventario.validation";
export type {
  MovimientoInventarioCreateInput,
  MovimientoInventarioUpdateInput,
} from "@/inventario/infrastructure/helpers/validations/inventario.validation";

// ---------------------------------------------------------------------------
// comentario
// NOTE: no Update schema on purpose - a review is immutable in the MVP.
// See `comentario.validation.ts` for the reasoning.
// ---------------------------------------------------------------------------
export { ComentarioCreateSchema } from "@/comentario/infrastructure/helpers/validations/comentario.validation";
export type { ComentarioCreateInput } from "@/comentario/infrastructure/helpers/validations/comentario.validation";