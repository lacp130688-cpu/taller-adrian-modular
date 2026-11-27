/**
 * Structural catalogue and stock-ledger types owned by the domain.
 *
 * They mirror the persisted rows without importing Supabase or the legacy
 * data-access tree. The adapter keeps them in sync with the concrete repositories.
 */
import type { Paginado, RangoPaginado } from "@/cliente/domain/entities/cliente";
export type { Paginado, RangoPaginado } from "@/cliente/domain/entities/cliente";

/** Catalogue categories, mirroring the database CHECK constraint. */
export type TipoRepuesto =
  | "FRENOS"
  | "MOTOR"
  | "SUSPENSION_DIRECCION"
  | "TRANSMISION"
  | "ELECTRICO_ILUMINACION"
  | "FILTROS"
  | "ACEITES_LUBRICANTES"
  | "REFRIGERACION"
  | "CARROCERIA"
  | "INSUMOS"
  | "OTROS";

/** Ledger direction: `cantidad` is always positive. */
export type TipoMovimiento = "ENTRADA" | "SALIDA";

export interface RepuestoFila {
  id: number; nombre: string; tipo: TipoRepuesto; marca: string | null;
  nro_parte: string | null; tamano: string | null; modelo_aplica: string | null;
  unidad_medida: string | null; stock_minimo: number | null;
  precio_compra: number; precio_venta: number; cantidad_maxima: number | null;
  created_at: string;
}

/** Persisted catalogue row under its legacy name, kept for old importers. */
export type RepuestoInsumoRow = { [K in keyof RepuestoFila]: RepuestoFila[K] };

export type RepuestoInsert = { nombre: string; tipo: TipoRepuesto } &
  Partial<Omit<RepuestoFila, "nombre" | "tipo">>;

export type RepuestoUpdate = Partial<RepuestoFila>;

export interface MovimientoFila {
  id: number; id_repuesto: number; tipo: TipoMovimiento; cantidad: number;
  fecha: string; motivo: string | null; created_at: string;
}

/** Persisted ledger row under its legacy name, kept for old importers. */
export type MovimientoInventarioRow = { [K in keyof MovimientoFila]: MovimientoFila[K] };

export type MovimientoInsert = { id_repuesto: number; tipo: TipoMovimiento; cantidad: number } &
  Partial<Pick<MovimientoFila, "id" | "fecha" | "motivo" | "created_at">>;

/** The ledger columns needed to derive stock, plus their part id. */
export type MovimientoParaStock = Pick<MovimientoFila, "id_repuesto" | "tipo" | "cantidad">;

export interface FiltroMovimientos {
  rango?: RangoPaginado;
  idRepuesto?: number;
}

/** All catalogue items together with the full ledger, for a stock report. */
export interface RepuestosConLedger {
  repuestos: Paginado<RepuestoFila>;
  movimientos: MovimientoParaStock[];
}
