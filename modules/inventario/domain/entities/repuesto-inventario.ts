/**
 * Structural catalogue and stock-ledger types owned by the domain.
 *
 * They mirror the persisted rows without importing Supabase or the legacy
 * data-access tree. The adapter keeps them in sync with the concrete repositories.
 */
import type { Paginado, RangoPaginado } from "@/domain/api";
export type { Paginado, RangoPaginado } from "@/domain/api";
import type {
  RepuestoFila,
  RepuestoInsumoRow,
  MovimientoFila,
  MovimientoInsert,
} from "@/domain/read-models";
export type {
  RepuestoFila,
  RepuestoInsumoRow,
  MovimientoFila,
  MovimientoInsert,
} from "@/domain/read-models";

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

export type RepuestoInsert = { nombre: string; tipo: TipoRepuesto } &
  Partial<Omit<RepuestoFila, "nombre" | "tipo">>;

export type RepuestoUpdate = Partial<RepuestoFila>;

/** Persisted ledger row under its legacy name, kept for old importers. */
export type MovimientoInventarioRow = { [K in keyof MovimientoFila]: MovimientoFila[K] };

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
