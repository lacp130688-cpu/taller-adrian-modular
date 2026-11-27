/**
 * Barrel for the repository layer.
 *
 * Route handlers must never import a repository module directly: importing from
 * `@/lib/repositories` keeps the data-access surface in one place and makes a
 * rename a single-file change.
 *
 * The shared {@link Paginado} envelope is re-exported here too.
 */
export type { Paginado } from "./shared";

export { ClienteRepository } from "@/cliente/infrastructure/persistence/cliente.repository";
export type { ClienteConHistorial, ClienteConVehiculos } from "@/cliente/infrastructure/persistence/cliente.repository";

export { VehiculoRepository } from "@/vehiculo/infrastructure/persistence/vehiculo.repository";
export type { VehiculoConHistorial } from "@/vehiculo/infrastructure/persistence/vehiculo.repository";

export { CitaRepository } from "@/cita/infrastructure/persistence/cita.repository";
export type { CitaConVehiculo } from "@/cita/infrastructure/persistence/cita.repository";

export { ComentarioRepository } from "@/comentario/infrastructure/persistence/comentario.repository";

export { HorarioBloqueadoRepository } from "@/horario-bloqueado/infrastructure/persistence/horario-bloqueado.repository";

export { ServicioRepository } from "@/servicio/infrastructure/persistence/servicio.repository";

export { RepuestoRepository } from "@/inventario/infrastructure/persistence/repuesto.repository";

export { InventarioRepository } from "@/inventario/infrastructure/persistence/inventario.repository";

export { StorageRepository, pathFromPublicUrl } from "./storage.repository";
