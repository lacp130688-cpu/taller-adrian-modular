/**
 * Work-order contracts consumed by the service and its adapters.
 * Read views come from earlier slices; no use case crosses the `cita` boundary.
 */
import type { ConsumoInsert, ConsumoUpdate, FiltroEstadoServicio, OrdenConDetalles, OrdenServicioUpdate, Paginado, RangoPaginado } from "@/servicio/domain/entities/servicio";
import type {
  CitaFila,
  ConsumoConRepuestoFila,
  ConsumoFila,
  MovimientoFila,
  MovimientoInsert,
  OrdenServicioFila,
  OrdenServicioInsert,
  RepuestoFila,
  VehiculoFila,
} from "@/domain/read-models";

/** Narrow view of the cita-owned method needed by service rules. */
export interface LecturaCitasPort {
  obtenerPorId(id: number): Promise<CitaFila | null>;
}

export interface LecturaVehiculosPort {
  obtenerPorId(id: number): Promise<VehiculoFila | null>;
}

export interface LecturaRepuestosPort {
  obtenerPorId(id: number): Promise<RepuestoFila | null>;
}

/** Inventory write view used when a service registers a consumed part. */
export interface InventarioPuerto {
  stockDeRepuesto(idRepuesto: number): Promise<number>;
  crearMovimiento(data: MovimientoInsert): Promise<MovimientoFila>;
}

export interface ServicioRepositoryPort {
  listar(rango?: RangoPaginado, estado?: FiltroEstadoServicio): Promise<Paginado<OrdenServicioFila>>;
  obtenerPorId(id: number): Promise<OrdenServicioFila | null>;
  crear(data: OrdenServicioInsert): Promise<OrdenServicioFila>;
  actualizar(id: number, data: OrdenServicioUpdate): Promise<OrdenServicioFila | null>;
  eliminar(id: number): Promise<boolean>;
  obtenerConDetalles(id: number): Promise<OrdenConDetalles | null>;
  listarTiemposPorCitas(idsCita: number[]): Promise<Map<number, number>>;
  listarConsumos(idServicio: number): Promise<ConsumoConRepuestoFila[]>;
  crearConsumo(data: ConsumoInsert): Promise<ConsumoFila>;
  actualizarConsumo(id: number, data: ConsumoUpdate): Promise<ConsumoFila | null>;
  eliminarConsumo(id: number): Promise<boolean>;
  obtenerConsumoPorId(id: number): Promise<ConsumoFila | null>;
}