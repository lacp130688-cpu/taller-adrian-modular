/**
 * Data access for `movimiento_inventario`, the append-only stock ledger.
 *
 * Two hard rules shape this file:
 *   1. There is NO `stock_actual` column. Current stock is
 *      `sum(ENTRADA) - sum(SALIDA)` and is derived in
 *      `InventarioService` with `calcularStockActual` from `lib/utils/stock.ts`.
 *   2. There is no transactional RPC in the assumed schema, so stock snapshots
 *      are built from two plain queries and aggregated in TypeScript. A Postgres
 *      function (`stock_actual(id_repuesto)`) would be the better long-term home
 *      for that maths - see the note on `listarRepuestosConStock`.
 */
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { calcularStockActual, type StockMovement } from "@/lib/utils/stock";
import type {
  MovimientoInventarioInsert,
  MovimientoInventarioRow,
  RepuestoInsumoRow,
} from "@/lib/supabase/types";

import { assertNoError, assertRows, assertSingle, type Paginado, type RangoPaginado } from "@/infrastructure/persistence/shared";

/**
 * The ledger columns needed to derive stock, plus which part they belong to.
 *
 * `select("id_repuesto, tipo, cantidad")` is used instead of `select("*")` on
 * purpose: the stock maths reads nothing else, and not shipping the timestamps
 * keeps the aggregate response small.
 */
export type MovimientoParaStock = StockMovement & { id_repuesto: number };

/** Optional filters accepted by {@link InventarioRepository.listarMovimientos}. */
export interface FiltroMovimientos {
  rango?: RangoPaginado;
  /** Restrict the ledger to a single part. */
  idRepuesto?: number;
}

/** A part plus the raw ledger rows its stock is derived from. */
export interface RepuestosConLedger {
  /** Every catalogue item, ordered by name. */
  repuestos: Paginado<RepuestoInsumoRow>;
  /** Every movement in the ledger, oldest first so the running total is readable. */
  movimientos: MovimientoParaStock[];
}

export class InventarioRepository {
  /** Page of ledger entries, newest first. */
  async listarMovimientos(filtro: FiltroMovimientos = {}): Promise<Paginado<MovimientoInventarioRow>> {
    const supabase = getSupabaseAdmin();

    let query = supabase
      .from("movimiento_inventario")
      .select("*", { count: "exact" })
      .order("fecha", { ascending: false })
      .order("id", { ascending: true });

    if (filtro.idRepuesto !== undefined) {
      query = query.eq("id_repuesto", filtro.idRepuesto);
    }

    if (filtro.rango !== undefined && filtro.rango.from !== null && filtro.rango.to !== null) {
      query = query.range(filtro.rango.from, filtro.rango.to);
    }

    const { data, count, error } = await query;

    return { data: assertRows({ data, error }), total: count ?? 0 };
  }

  /**
   * Appends a movement to the ledger.
   *
   * `fecha` is omitted when absent so the database stamps `now()`; the column is
   * never written with a JavaScript-generated timestamp, which would make the
   * audit trail depend on the server clock.
   *
   * `motivo` is an internal-only audit note (compensating movements created by
   * `ServicioService`); it is never accepted from the public API schemas.
   */
  async crearMovimiento(data: MovimientoInventarioInsert): Promise<MovimientoInventarioRow> {
    const supabase = getSupabaseAdmin();

    const payload: MovimientoInventarioInsert = {
      id_repuesto: data.id_repuesto,
      tipo: data.tipo,
      cantidad: data.cantidad,
      ...(data.fecha === undefined ? {} : { fecha: data.fecha }),
      ...(data.motivo === undefined ? {} : { motivo: data.motivo }),
    };

    const { data: row, error } = await supabase
      .from("movimiento_inventario")
      .insert(payload)
      .select("*")
      .single();

    return assertSingle({ data: row, error });
  }

  /**
   * Every movement of a single part, plus the derived stock.
   *
   * The only read of stock in the repository layer, and it is a pure function of
   * the ledger - nothing is persisted.
   */
  async stockDeRepuesto(idRepuesto: number): Promise<number> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("movimiento_inventario")
      .select("tipo, cantidad")
      .eq("id_repuesto", idRepuesto);

    return calcularStockActual(assertRows({ data, error }));
  }

  /**
   * All catalogue items together with the full ledger, for a stock report.
   *
   * Two queries by design: the assumed schema exposes no `stock_actual` column
   * and no RPC, so the snapshot is `repuestos` + `movimientos` and the maths
   * happens in `InventarioService`. The second query is unpaginated on purpose -
   * a partial ledger would produce a wrong stock, which is far worse than a
   * heavier response.
   *
   * Scaling note: once the ledger grows, move this aggregation into a Postgres
   * function and expose it through `supabase.rpc(...)`; the repository
   * signature would not have to change.
   */
  async listarRepuestosConStock(): Promise<RepuestosConLedger> {
    const supabase = getSupabaseAdmin();

    const [repuestosResult, movimientosResult] = await Promise.all([
      supabase.from("repuesto_insumo").select("*", { count: "exact" }).order("nombre", {
        ascending: true,
      }),
      supabase
        .from("movimiento_inventario")
        .select("id_repuesto, tipo, cantidad")
        .order("id", { ascending: true }),
    ]);

    return {
      repuestos: {
        data: assertRows({ data: repuestosResult.data, error: repuestosResult.error }),
        total: assertNoError({ data: repuestosResult.count, error: repuestosResult.error }) ?? 0,
      },
      movimientos: assertRows<MovimientoParaStock>({
        data: movimientosResult.data,
        error: movimientosResult.error,
      }),
    };
  }
}
