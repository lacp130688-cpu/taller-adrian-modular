/**
 * Catalogue and stock adapters. Every call delegates to the concrete Supabase
 * repository: no SQL, no RLS and no credentials live here. The injectable
 * delegate keeps the contracts testable and lets a double and an adapter be
 * compared with the same input.
 */
import type { FiltroMovimientos, Paginado, RangoPaginado, RepuestosConLedger, RepuestoFila, RepuestoInsert, RepuestoUpdate, TipoRepuesto, MovimientoFila, MovimientoInsert } from "@/inventario/domain/entities/repuesto-inventario";
import type { InventarioRepositoryPort, LecturaInventarioPort, LecturaRepuestosPort, RepuestoRepositoryPort } from "@/inventario/domain/ports/repuesto-inventario";
import { InventarioRepository } from "@/inventario/infrastructure/persistence/inventario.repository";
import { RepuestoRepository } from "@/inventario/infrastructure/persistence/repuesto.repository";

export class SupabaseRepuestoRepository
  implements RepuestoRepositoryPort, LecturaRepuestosPort
{
  constructor(private readonly delegate: RepuestoRepositoryPort = new RepuestoRepository()) {}

  listar(rango?: RangoPaginado, tipo?: TipoRepuesto): Promise<Paginado<RepuestoFila>> {
    return this.delegate.listar(rango, tipo);
  }
  obtenerPorId(id: number) { return this.delegate.obtenerPorId(id); }
  obtenerPorNombre(nombre: string, idExcluido?: number) {
    return this.delegate.obtenerPorNombre(nombre, idExcluido);
  }
  crear(data: RepuestoInsert) { return this.delegate.crear(data); }
  actualizar(id: number, data: RepuestoUpdate) { return this.delegate.actualizar(id, data); }
  eliminar(id: number) { return this.delegate.eliminar(id); }
  listarMovimientos(idRepuesto: number) { return this.delegate.listarMovimientos(idRepuesto); }
}

export class SupabaseInventarioRepository
  implements InventarioRepositoryPort, LecturaInventarioPort
{
  constructor(private readonly delegate: InventarioRepositoryPort = new InventarioRepository()) {}

  listarMovimientos(filtro?: FiltroMovimientos): Promise<Paginado<MovimientoFila>> {
    return this.delegate.listarMovimientos(filtro);
  }
  crearMovimiento(data: MovimientoInsert) { return this.delegate.crearMovimiento(data); }
  stockDeRepuesto(idRepuesto: number) { return this.delegate.stockDeRepuesto(idRepuesto); }
  listarRepuestosConStock(): Promise<RepuestosConLedger> {
    return this.delegate.listarRepuestosConStock();
  }
}
