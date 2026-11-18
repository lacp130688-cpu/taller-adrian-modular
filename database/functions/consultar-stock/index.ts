/**
 * `GET /functions/v1/consultar-stock` - current availability of the catalogue.
 *
 * Supports two optional filters: `?repuesto_id=` for one part and `?nombre=` for
 * a case-insensitive substring match. Both may be combined; the result set is
 * the intersection, which keeps the answer precise instead of guessing which one
 * the caller meant.
 *
 * STOCK IS NOT A COLUMN
 * There is no `stock_actual` in the database: current stock is
 * `sum(ENTRADA) - sum(SALIDA)` over the append-only `movimiento_inventario`
 * ledger, computed here exactly as `calcularStockActual` does it in
 * `lib/utils/stock.ts`. Deriving it is what makes "stock never goes negative"
 * enforceable - the only way to subtract is to append a SALIDA, and
 * `registrar-salida` refuses any SALIDA larger than the balance.
 *
 * `stock_bajo` uses `<=` on purpose: landing exactly on `stock_minimo` already
 * means the part needs reordering.
 *
 * Access: ADMIN and CLIENTE alike. Reading stock is a read, and the catalog is
 * not sensitive; row level visibility is enforced by the database policies.
 */
import { serve } from "jsr:@supabase/functions-js/edge-runtime.d.ts";

import { getUser, requireAuth } from "../_shared/auth.ts";
import { handleOptions } from "../_shared/cors.ts";
import { createDbClient } from "../_shared/db.ts";
import type { MovimientoInventarioRow } from "../_shared/db.ts";
import { handleError, HttpError, ok } from "../_shared/response.ts";

/** One catalogue item enriched with its derived stock. */
interface RepuestoConStock {
  id_repuesto: number;
  nombre: string;
  tipo: string;
  marca: string | null;
  /** Normalised to 0 when the catalogue row leaves it NULL. */
  stock_minimo: number;
  precio_venta: number;
  /** Derived from the ledger. Never persisted. */
  stock_actual: number;
  /** `stock_actual <= stock_minimo`: the part needs reordering. */
  stock_bajo: boolean;
}

serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return handleOptions(req);
  }

  if (req.method !== "GET") {
    return handleError(
      HttpError.badRequest("Método no permitido", [
        "Este endpoint solo acepta peticiones GET.",
      ])
    );
  }

  try {
    requireAuth(await getUser(req));

    const url = new URL(req.url);
    const idRepuesto = leerIdOpcional(url.searchParams, "repuesto_id");
    const nombre = leerTextoOpcional(url.searchParams, "nombre");

    const supabase = createDbClient();

    let consulta = supabase.from("repuesto_insumo").select("*");

    if (idRepuesto !== null) {
      consulta = consulta.eq("id", idRepuesto);
    }

    if (nombre !== null) {
      // `ilike` is PostgREST's case-insensitive LIKE. The pattern is built from
      // the caller's own parameter, so the wildcards it injects are the intended
      // behaviour (substring search) and it cannot widen into another column.
      consulta = consulta.ilike("nombre", `%${escaparPatron(nombre)}%`);
    }

    const { data: repuestos, error: repuestosError } = await consulta.order("nombre", {
      ascending: true,
    });

    if (repuestosError !== null) {
      throw new Error(`Error al cargar los repuestos: ${repuestosError.message}`);
    }

    // Asking for one specific part that does not exist is a 404, not an empty
    // list: an empty list would be indistinguishable from "your filter matched
    // nothing", and the caller asked about a known id.
    if (idRepuesto !== null && (repuestos ?? []).length === 0) {
      throw HttpError.notFound("Repuesto no encontrado", [
        `No existe un repuesto o insumo con el id ${idRepuesto}.`,
      ]);
    }

    const movimientos = await cargarMovimientos(supabase, idRepuesto);
    const stockPorRepuesto = agruparStock(movimientos);

    const items: RepuestoConStock[] = (repuestos ?? []).map((repuesto) => {
      const stockMinimo = repuesto.stock_minimo ?? 0;
      const stockActual = stockPorRepuesto.get(repuesto.id) ?? 0;

      return {
        id_repuesto: repuesto.id,
        nombre: repuesto.nombre,
        tipo: repuesto.tipo,
        marca: repuesto.marca,
        stock_minimo: stockMinimo,
        precio_venta: repuesto.precio_venta,
        stock_actual: stockActual,
        stock_bajo: stockActual <= stockMinimo,
      };
    });

    return ok({ repuestos: items }, "Stock consultado correctamente");
  } catch (error) {
    return handleError(error);
  }
});

// ---------------------------------------------------------------------------
// Data access
// ---------------------------------------------------------------------------

/**
 * Reads the ledger, scoped to one part when the request asked for one.
 *
 * A single unordered read of the whole ledger is deliberate: a partial ledger
 * would produce a wrong stock, which is far worse than a heavier response. For
 * a workshop catalogue the ledger is small enough that the trade is obvious;
 * the note in `lib/repositories/inventario.repository.ts` says the same thing
 * and names the Postgres function that would scale it.
 */
async function cargarMovimientos(
  supabase: ReturnType<typeof createDbClient>,
  idRepuesto: number | null
): Promise<MovimientoInventarioRow[]> {
  let consulta = supabase.from("movimiento_inventario").select("*");

  if (idRepuesto !== null) {
    consulta = consulta.eq("id_repuesto", idRepuesto);
  }

  const { data, error } = await consulta.order("id", { ascending: true });

  if (error !== null) {
    throw new Error(`Error al cargar los movimientos: ${error.message}`);
  }

  return data ?? [];
}

/**
 * Sums the ledger per part: `ENTRADA` adds, `SALIDA` subtracts.
 *
 * `cantidad` is always positive by validation, so `tipo` alone carries the
 * direction. An unrecognised `tipo` is warned about and contributes nothing,
 * rather than silently skewing the balance in one direction or the other.
 */
function agruparStock(movimientos: MovimientoInventarioRow[]): Map<number, number> {
  const stockPorRepuesto = new Map<number, number>();

  for (const movimiento of movimientos) {
    let delta: number;

    switch (movimiento.tipo) {
      case "ENTRADA":
        delta = movimiento.cantidad;
        break;
      case "SALIDA":
        delta = -movimiento.cantidad;
        break;
      default:
        console.warn(
          `[consultar-stock] Unknown movement type "${String(movimiento.tipo)}" ignored`
        );
        continue;
    }

    stockPorRepuesto.set(
      movimiento.id_repuesto,
      (stockPorRepuesto.get(movimiento.id_repuesto) ?? 0) + delta
    );
  }

  return stockPorRepuesto;
}

// ---------------------------------------------------------------------------
// Query string parsing
// ---------------------------------------------------------------------------

/**
 * Reads an optional positive integer query parameter.
 *
 * Absent or blank means "not filtered". Present but unusable is a 400 rather
 * than a silently ignored filter: answering with the full list when the caller
 * asked for one row is a bug that is very hard to notice.
 */
function leerIdOpcional(params: URLSearchParams, clave: string): number | null {
  const bruto = params.get(clave);

  if (bruto === null || bruto.trim().length === 0) {
    return null;
  }

  const valor = Number(bruto.trim());

  if (!Number.isSafeInteger(valor) || valor <= 0) {
    throw HttpError.badRequest("Parámetro inválido", [
      `El parámetro ${clave} debe ser un número entero positivo.`,
    ]);
  }

  return valor;
}

/** Reads an optional free-text query parameter, trimmed. */
function leerTextoOpcional(params: URLSearchParams, clave: string): string | null {
  const bruto = params.get(clave);

  if (bruto === null) {
    return null;
  }

  const valor = bruto.trim();

  return valor.length > 0 ? valor : null;
}

/**
 * Neutralises LIKE metacharacters in the caller's text.
 *
 * Without this, a part actually named "Filtro 100%" would never match a search
 * for `100%`, because `%` would be read as "match anything" - the search would
 * silently return rows the caller did not ask for. `_` is escaped for the same
 * reason.
 */
function escaparPatron(valor: string): string {
  return valor.replace(/[\\%_]/g, (caracter) => `\\${caracter}`);
}