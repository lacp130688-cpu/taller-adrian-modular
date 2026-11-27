/**
 * Catalogue and stock contracts consumed by the services and their adapters.
 *
 * Every signature mirrors `RepuestoRepository` / `InventarioRepository`, so a
 * `satisfies` check on the adapter detects drift without a coercion. The two
 * read views are deliberately small: `servicio` consumes data, never a
 * foreign use case.
 */
import type { FiltroMovimientos, MovimientoFila, MovimientoInsert, Paginado, RangoPaginado, RepuestosConLedger, RepuestoFila, RepuestoInsert, RepuestoUpdate, TipoRepuesto } from "@/inventario/domain/entities/repuesto-inventario";

export interface RepuestoRepositoryPort {
  listar(rango?: RangoPaginado, tipo?: TipoRepuesto): Promise<Paginado<RepuestoFila>>;
  obtenerPorId(id: number): Promise<RepuestoFila | null>;
  obtenerPorNombre(nombre: string, idExcluido?: number): Promise<RepuestoFila | null>;
  crear(data: RepuestoInsert): Promise<RepuestoFila>;
  actualizar(id: number, data: RepuestoUpdate): Promise<RepuestoFila | null>;
  eliminar(id: number): Promise<boolean>;
  listarMovimientos(idRepuesto: number): Promise<MovimientoFila[]>;
}

/** Read-only catalogue view for `servicio` consumption rules. */
export interface LecturaRepuestosPort {
  obtenerPorId(id: number): Promise<RepuestoFila | null>;
}

export interface InventarioRepositoryPort {
  listarMovimientos(filtro?: FiltroMovimientos): Promise<Paginado<MovimientoFila>>;
  crearMovimiento(data: MovimientoInsert): Promise<MovimientoFila>;
  stockDeRepuesto(idRepuesto: number): Promise<number>;
  listarRepuestosConStock(): Promise<RepuestosConLedger>;
}

/** Read-only ledger view behind the stock use case. */
export interface LecturaInventarioPort {
  stockDeRepuesto(idRepuesto: number): Promise<number>;
  listarRepuestosConStock(): Promise<RepuestosConLedger>;
}
