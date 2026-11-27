/**
 * Barrel for the repository layer.
 *
 * Route handlers must never import a repository module directly: importing from
 * `@/lib/repositories` keeps the data-access surface in one place and makes a
 * rename a single-file change.
 *
 * Shared contracts ({@link Paginado}, {@link RangoPaginado}) are re-exported
 * here too, because every service takes a pagination window in its signature.
 */
export {
  assertNoError,
  assertRows,
  assertSingle,
  escapeLike,
} from "./shared";
export type { Paginado, RangoPaginado } from "./shared";

export { ClienteRepository } from "./cliente.repository";
export type { ClienteConHistorial, ClienteConVehiculos } from "./cliente.repository";

export { VehiculoRepository } from "./vehiculo.repository";
export type { VehiculoConHistorial } from "./vehiculo.repository";

export { CitaRepository } from "./cita.repository";
export type {
  CitaConVehiculo,
  CitaConVehiculoOpcional,
  FiltroCitas,
} from "./cita.repository";

export { ComentarioRepository } from "./comentario.repository";
export type { ComentarioFila, FiltroComentarios } from "./comentario.repository";

export { HorarioBloqueadoRepository } from "./horario-bloqueado.repository";
export type { FiltroHorarioBloqueado } from "./horario-bloqueado.repository";

export { ServicioRepository } from "./servicio.repository";
export type { ConsumoConRepuesto, ServicioConDetalles } from "./servicio.repository";

export { RepuestoRepository } from "./repuesto.repository";

export { InventarioRepository } from "./inventario.repository";
export type { FiltroMovimientos, MovimientoParaStock, RepuestosConLedger } from "./inventario.repository";

export { StorageRepository, MAX_FOTO_BYTES, sanitizeImageContentType, pathFromPublicUrl } from "./storage.repository";
export type { SubidaFotoResultado } from "./storage.repository";
