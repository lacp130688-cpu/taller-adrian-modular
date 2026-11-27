/** Thin work-order operations; every business rule stays in `ServicioService`. */
import type { ConsumoConRepuestoFila, FiltroEstadoServicio, OrdenServicioFila, OrdenServicioInsert, OrdenServicioUpdate, Paginado, RangoPaginado } from "@/servicio/domain/entities/servicio";
import type { ServicioRepositoryPort } from "@/servicio/domain/ports/servicio";
export class ListarOrdenesServicio {
  constructor(private readonly servicios: ServicioRepositoryPort) {}
  ejecutar(rango?: RangoPaginado, estado?: FiltroEstadoServicio): Promise<Paginado<OrdenServicioFila>> { return this.servicios.listar(rango, estado); }
}
export class CrearOrdenServicio {
  constructor(private readonly servicios: ServicioRepositoryPort) {}
  ejecutar(data: OrdenServicioInsert): Promise<OrdenServicioFila> { return this.servicios.crear(data); }
}
export class CerrarOrdenServicio {
  constructor(private readonly servicios: ServicioRepositoryPort) {}
  ejecutar(id: number, data: OrdenServicioUpdate): Promise<OrdenServicioFila | null> { return this.servicios.actualizar(id, data); }
}
export class ListarConsumosServicio {
  constructor(private readonly servicios: ServicioRepositoryPort) {}
  porOrden(idServicio: number): Promise<ConsumoConRepuestoFila[]> { return this.servicios.listarConsumos(idServicio); }
}