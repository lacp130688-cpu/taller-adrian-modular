/** Delegating work-order adapter: no SQL, RLS, credentials or foreign use case. */
import type {
  ConsumoConRepuestoFila, ConsumoFila, ConsumoInsert, ConsumoUpdate,
  FiltroEstadoServicio, OrdenConDetalles, OrdenServicioFila, OrdenServicioInsert,
  OrdenServicioUpdate, Paginado, RangoPaginado,
} from "@/servicio/domain/entities/servicio";
import type { ServicioRepositoryPort } from "@/servicio/domain/ports/servicio";
import { ServicioRepository } from "@/servicio/infrastructure/persistence/servicio.repository";
export class SupabaseServicioRepository implements ServicioRepositoryPort {
  constructor(private readonly delegate: ServicioRepositoryPort = new ServicioRepository()) {}
  listar(rango?: RangoPaginado, estado?: FiltroEstadoServicio): Promise<Paginado<OrdenServicioFila>> { return this.delegate.listar(rango, estado); }
  obtenerPorId(id: number): Promise<OrdenServicioFila | null> { return this.delegate.obtenerPorId(id); }
  crear(data: OrdenServicioInsert): Promise<OrdenServicioFila> { return this.delegate.crear(data); }
  actualizar(id: number, data: OrdenServicioUpdate): Promise<OrdenServicioFila | null> { return this.delegate.actualizar(id, data); }
  eliminar(id: number): Promise<boolean> { return this.delegate.eliminar(id); }
  obtenerConDetalles(id: number): Promise<OrdenConDetalles | null> { return this.delegate.obtenerConDetalles(id); }
  listarTiemposPorCitas(idsCita: number[]): Promise<Map<number, number>> { return this.delegate.listarTiemposPorCitas(idsCita); }
  listarConsumos(idServicio: number): Promise<ConsumoConRepuestoFila[]> { return this.delegate.listarConsumos(idServicio); }
  crearConsumo(data: ConsumoInsert): Promise<ConsumoFila> { return this.delegate.crearConsumo(data); }
  actualizarConsumo(id: number, data: ConsumoUpdate): Promise<ConsumoFila | null> { return this.delegate.actualizarConsumo(id, data); }
  eliminarConsumo(id: number): Promise<boolean> { return this.delegate.eliminarConsumo(id); }
  obtenerConsumoPorId(id: number): Promise<ConsumoFila | null> { return this.delegate.obtenerConsumoPorId(id); }
}