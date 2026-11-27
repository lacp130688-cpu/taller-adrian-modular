/**
 * Inventory maths.
 *
 * Stock is NOT a column: it is derived from the append-only
 * `movimiento_inventario` ledger as `ENTRADA - SALIDA`. Keeping it derived means
 * a lost update can never silently corrupt the on-hand quantity.
 */
import type { MovimientoInventario } from "@/types/inventario";

/** The only two fields needed to derive stock from a movement. */
export type StockMovement = Pick<MovimientoInventario, "tipo" | "cantidad">;

/**
 * Current on-hand quantity for a part.
 *
 * A negative result is legitimate and meaningful: it means the ledger recorded
 * more SALIDA than ENTRADA (oversold stock), and the caller decides whether to
 * clamp, warn or block.
 *
 * `cantidad` is always positive by validation, so `tipo` alone carries the
 * direction. An unrecognised `tipo` is logged and contributes nothing rather
 * than silently skewing the total in either direction.
 */
export function calcularStockActual(movimientos: StockMovement[]): number {
  return movimientos.reduce((total, movimiento) => {
    switch (movimiento.tipo) {
      case "ENTRADA":
        return total + movimiento.cantidad;
      case "SALIDA":
        return total - movimiento.cantidad;
      default:
        console.warn(
          `[calcularStockActual] Unknown movement type "${String(movimiento.tipo)}" ignored`
        );
        return total;
    }
  }, 0);
}

/**
 * Whether a part is at (or below) its reorder threshold.
 *
 * Uses `<=` on purpose: landing exactly on the minimum already means the part
 * needs reordering, and `<` would let a part fall one unit under the threshold
 * without raising an alert.
 */
export function esStockBajo(stockActual: number, stockMinimo: number): boolean {
  return stockActual <= stockMinimo;
}