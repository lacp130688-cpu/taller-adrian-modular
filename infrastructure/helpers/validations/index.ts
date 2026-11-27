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
export { ClienteCreateSchema, ClienteUpdateSchema } from "./cliente.validation";
export type { ClienteCreateInput, ClienteUpdateInput } from "./cliente.validation";

// ---------------------------------------------------------------------------
// vehiculo
// ---------------------------------------------------------------------------
export { VehiculoCreateSchema, VehiculoUpdateSchema } from "./vehiculo.validation";
export type { VehiculoCreateInput, VehiculoUpdateInput } from "./vehiculo.validation";

// ---------------------------------------------------------------------------
// cita_mecanica
// ---------------------------------------------------------------------------
export {
  CitaMecanicaCreateSchema,
  CitaMecanicaUpdateSchema,
} from "./cita.validation";
export type { CitaMecanicaCreateInput, CitaMecanicaUpdateInput } from "./cita.validation";

// ---------------------------------------------------------------------------
// horario_bloqueado
// ---------------------------------------------------------------------------
export {
  AbastecimientoAtenderSchema,
  HorarioBloqueadoConflictosQuerySchema,
  HorarioBloqueadoCreateSchema,
  HorarioBloqueadoUpdateSchema,
} from "./horario-bloqueado.validation";
export type {
  AbastecimientoAtenderInput,
  HorarioBloqueadoConflictosQuery,
  HorarioBloqueadoCreateInput,
  HorarioBloqueadoUpdateInput,
} from "./horario-bloqueado.validation";

// ---------------------------------------------------------------------------
// servicio_mecanico
// ---------------------------------------------------------------------------
export {
  ServicioMecanicoCreateSchema,
  ServicioMecanicoUpdateSchema,
} from "./servicio.validation";
export type {
  ServicioMecanicoCreateInput,
  ServicioMecanicoUpdateInput,
} from "./servicio.validation";

// ---------------------------------------------------------------------------
// repuesto_insumo
// ---------------------------------------------------------------------------
export {
  RepuestoInsumoCreateSchema,
  RepuestoInsumoUpdateSchema,
} from "./repuesto.validation";
export type {
  RepuestoInsumoCreateInput,
  RepuestoInsumoUpdateInput,
} from "./repuesto.validation";

// ---------------------------------------------------------------------------
// movimiento_inventario
// ---------------------------------------------------------------------------
export {
  MovimientoInventarioCreateSchema,
  MovimientoInventarioUpdateSchema,
} from "./inventario.validation";
export type {
  MovimientoInventarioCreateInput,
  MovimientoInventarioUpdateInput,
} from "./inventario.validation";

// ---------------------------------------------------------------------------
// comentario
// NOTE: no Update schema on purpose - a review is immutable in the MVP.
// See `comentario.validation.ts` for the reasoning.
// ---------------------------------------------------------------------------
export { ComentarioCreateSchema } from "./comentario.validation";
export type { ComentarioCreateInput } from "./comentario.validation";