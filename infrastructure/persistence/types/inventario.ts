/**
 * `movimiento_inventario` table - the append-only stock ledger.
 *
 * Current stock is never stored as a column: it is derived by summing
 * ENTRADA minus SALIDA. See `lib/utils/stock.ts`.
 */
import type { TipoMovimiento } from "@/types/api";

/** Full row as returned by the database. */
export interface MovimientoInventario {
  id: number;
  id_repuesto: number;
  tipo: TipoMovimiento;
  /** Always positive; `tipo` carries the direction of the movement. */
  cantidad: number;
  /** timestamptz, serialised as an ISO 8601 string. Defaults to now(). */
  fecha: string;
  created_at: string;
}

/** Payload accepted when registering a stock movement. */
export interface MovimientoInventarioCreate {
  id_repuesto: number;
  tipo: TipoMovimiento;
  cantidad: number;
  /** Optional: defaults to `now()` server-side. */
  fecha?: string | null;
}

/**
 * Movements are an audit ledger, so no update payload is exposed here.
 * Corrections must be performed with a compensating movement.
 */
export type MovimientoInventarioUpdate = never;