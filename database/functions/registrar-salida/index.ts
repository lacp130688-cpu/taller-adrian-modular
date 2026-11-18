/**
 * `POST /functions/v1/registrar-salida` - appends a SALIDA to the stock ledger.
 *
 * ADMIN only: it is a write, and per the spec only ADMIN may write.
 *
 * ATOMICITY - READ THIS BEFORE "FIXING" THE INSERT BELOW
 * The ideal implementation validates the balance and appends the movement in one
 * transaction, which needs a Postgres function such as
 * `ejecutar_salida(id_repuesto, cantidad)` called through `supabase.rpc(...)`.
 *
 * That function DOES NOT EXIST in this project. `Functions` in
 * `lib/supabase/types.ts` is `[_ in never]: never` - the assumed schema exposes
 * no RPC at all - and there is no `supabase/migrations/` directory defining one.
 * So there is nothing to call, and calling a name that does not exist would fail
 * at runtime with a PostgREST error, not at compile time.
 *
 * The path below is therefore the SAME non-transactional one the Next REST API
 * takes (`InventarioService.registrarSalida`), with the same known limitation,
 * stated plainly:
 *
 *   The balance is READ and then a row is WRITTEN with no lock in between, so two
 *   concurrent SALIDAs can both observe the same balance and both be accepted.
 *   Together they can drive the real stock negative, which breaks rules 18-19.
 *
 * The read-checked-then-insert order was chosen on purpose: the safe failure
 * mode is a rejected request, while the unsafe one is stock silently oversold.
 *
 * THE ACTUAL FIX, when the backend is provisioned
 *   1. Write `ejecutar_salida(p_repuesto integer, p_cantidad integer)` as a
 *      Postgres function that locks the part (`SELECT ... FOR UPDATE` on the
 *      ledger), recomputes the balance inside the transaction, raises when the
 *      quantity exceeds it, and inserts the movement.
 *   2. Regenerate `lib/supabase/types.ts` so `Functions` lists it.
 *   3. Replace the block marked `NON-TRANSACTIONAL FALLBACK` below with
 *      `supabase.rpc("ejecutar_salida", { p_repuesto, p_cantidad })`.
 * Until all three are done, the balance check here is a best-effort guard, not a
 * guarantee.
 */
import { serve } from "jsr:@supabase/functions-js/edge-runtime.d.ts";

import { getUser, requireAdmin } from "../_shared/auth.ts";
import { handleOptions } from "../_shared/cors.ts";
import { createDbClient } from "../_shared/db.ts";
import type { MovimientoInventarioRow } from "../_shared/db.ts";
import {
  created,
  ERROR_CODES,
  handleError,
  HttpError,
  parseJsonBody,
} from "../_shared/response.ts";

serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return handleOptions(req);
  }

  if (req.method !== "POST") {
    return handleError(
      HttpError.badRequest("Método no permitido", [
        "Este endpoint solo acepta peticiones POST.",
      ])
    );
  }

  try {
    requireAdmin(await getUser(req));

    const body = await parseJsonBody(req);
    const idRepuesto = parseIdRepuesto(body["id_repuesto"]);
    const cantidad = parseCantidad(body["cantidad"]);

    const supabase = createDbClient();

    // 1. The part must exist. Checked before the balance so a typo produces a
    //    "not found" rather than a misleading "insufficient stock".
    const { data: repuesto, error: repuestoError } = await supabase
      .from("repuesto_insumo")
      .select("*")
      .eq("id", idRepuesto)
      .maybeSingle();

    if (repuestoError !== null) {
      throw new Error(`Error al consultar el repuesto: ${repuestoError.message}`);
    }

    if (repuesto === null) {
      throw HttpError.notFound("Repuesto no encontrado", [
        `No existe un repuesto o insumo con el id ${idRepuesto}.`,
      ]);
    }

    // 2. Derive the balance from the ledger.
    const { data: movimientos, error: movimientosError } = await supabase
      .from("movimiento_inventario")
      .select("*")
      .eq("id_repuesto", idRepuesto);

    if (movimientosError !== null) {
      throw new Error(`Error al consultar los movimientos: ${movimientosError.message}`);
    }

    const stockActual = calcularStockActual(movimientos ?? []);

    // 3. Rules 18-19: a SALIDA larger than the balance is refused, never clamped.
    if (cantidad > stockActual) {
      throw new HttpError(
        409,
        ERROR_CODES.STOCK_INSUFICIENTE,
        "Stock insuficiente para realizar la salida",
        [
          `Stock disponible: ${stockActual}.`,
          `Cantidad solicitada: ${cantidad}.`,
        ]
      );
    }

    // 4. NON-TRANSACTIONAL FALLBACK.
    //    See the header comment: `ejecutar_salida` does not exist yet, so the
    //    movement is appended with a plain INSERT and the check above is not
    //    atomic with it.
    const { data: movimiento, error: insertError } = await supabase
      .from("movimiento_inventario")
      .insert({ id_repuesto: idRepuesto, tipo: "SALIDA", cantidad })
      .select("*")
      .single();

    if (insertError !== null || movimiento === null) {
      throw new Error(`Error al registrar la salida: ${insertError?.message ?? "sin fila devuelta"}`);
    }

    return created(
      {
        movimiento: movimiento as MovimientoInventarioRow,
        stock_anterior: stockActual,
        stock_resultante: stockActual - cantidad,
      },
      "Salida registrada"
    );
  } catch (error) {
    return handleError(error);
  }
});

// ---------------------------------------------------------------------------
// Stock maths
// ---------------------------------------------------------------------------

/**
 * `sum(ENTRADA) - sum(SALIDA)` over the ledger of a single part.
 *
 * `cantidad` is always positive by validation, so `tipo` alone carries the
 * direction. An unrecognised `tipo` is warned about and contributes nothing.
 */
function calcularStockActual(movimientos: MovimientoInventarioRow[]): number {
  return movimientos.reduce((total, movimiento) => {
    switch (movimiento.tipo) {
      case "ENTRADA":
        return total + movimiento.cantidad;
      case "SALIDA":
        return total - movimiento.cantidad;
      default:
        console.warn(
          `[registrar-salida] Unknown movement type "${String(movimiento.tipo)}" ignored`
        );
        return total;
    }
  }, 0);
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

/**
 * Reads the part id.
 *
 * A numeric string is accepted because a client serialising a form field sends
 * `"12"`, not `12`.
 */
function parseIdRepuesto(valor: unknown): number {
  const candidato = normalizarNumero(valor);

  if (typeof candidato !== "number" || !Number.isSafeInteger(candidato) || candidato <= 0) {
    throw HttpError.badRequest("Datos inválidos", [
      "El id del repuesto debe ser un número entero positivo.",
    ]);
  }

  return candidato;
}

/**
 * Reads the quantity.
 *
 * Must be a strictly positive INTEGER. A fractional quantity is rejected rather
 * than rounded: `0.5` litres out is not a decision this endpoint should make on
 * the caller's behalf, and an integral column would reject the insert anyway.
 */
function parseCantidad(valor: unknown): number {
  const candidato = normalizarNumero(valor);

  if (typeof candidato !== "number" || !Number.isSafeInteger(candidato) || candidato <= 0) {
    throw HttpError.badRequest("Datos inválidos", [
      "La cantidad debe ser un número entero mayor que cero.",
    ]);
  }

  return candidato;
}

/** Coerces a numeric string; leaves every other value untouched. */
function normalizarNumero(valor: unknown): unknown {
  if (typeof valor === "string" && valor.trim().length > 0) {
    return Number(valor);
  }

  return valor;
}