/**
 * Work-order contracts consumed by the service and its adapters.
 * Read views come from earlier slices; no use case crosses the `cita` boundary.
 */
import type { ConsumoConRepuestoFila, ConsumoFila, ConsumoInsert, ConsumoUpdate, FiltroEstadoServicio, OrdenConDetalles, OrdenServicioFila, OrdenServicioInsert, OrdenServicioUpdate, Paginado, RangoPaginado } from "@/servicio/domain/entities/servicio";
import type { CitaRepositoryPort, LecturaVehiculosPort } from "@/cita/domain/ports/cita";
import type { LecturaRepuestosPort } from "@/inventario/domain/ports/repuesto-inventario";
export type { LecturaRepuestosPort, LecturaVehiculosPort };
/** Narrow view of the cita-owned method; the signature is not duplicated here. */
export type LecturaCitasPort = Pick<CitaRepositoryPort, "obtenerPorId">;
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