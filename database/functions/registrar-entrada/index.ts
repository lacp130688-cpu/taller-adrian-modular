/**
 * `POST /functions/v1/registrar-entrada` - appends an ENTRADA to the stock ledger.
 *
 * ADMIN only: it is a write, and per the spec only ADMIN may write.
 *
 * WHY THIS ENDPOINT IS SIMPLER THAN `registrar-salida`
 * An ENTRADA can only ever RAISE stock, so there is no balance to validate and
 * no way to drive stock below zero from here. It therefore needs no read of the
 * ledger, and it does not need a transaction: the single INSERT is atomic on its
 * own, and there is no prior check whose result could go stale.
 *
 * The ledger is append-only, so a movement is never updated or deleted: a
 * mistake is corrected by appending its inverse, which keeps the audit trail
 * complete.
 */
import { serve } from "jsr:@supabase/functions-js/edge-runtime.d.ts";

import { getUser, requireAdmin } from "../_shared/auth.ts";
import { handleOptions } from "../_shared/cors.ts";
import { createDbClient } from "../_shared/db.ts";
import type { MovimientoInventarioInsert, MovimientoInventarioRow } from "../_shared/db.ts";
import { created, handleError, HttpError, parseJsonBody } from "../_shared/response.ts";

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
    const fecha = parseFechaOpcional(body["fecha"]);

    const supabase = createDbClient();

    // The part must exist: the ledger row carries a foreign key, and a 404 with
    // an explicit message is far clearer than a raw FK violation.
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

    // `fecha` is omitted when the caller did not send one, so the DATABASE stamps
    // `now()`. Writing a JavaScript generated timestamp instead would make the
    // audit trail depend on the edge region's clock.
    //
    // The explicit type annotation is required: without it the literal `"ENTRADA"`
    // widens to `string`, which is not assignable to `TipoMovimiento`. Inlining
    // the object into `.insert(...)` would be contextually typed instead, which
    // is why this one call site needs the annotation and the other does not.
    const carga: MovimientoInventarioInsert = {
      id_repuesto: idRepuesto,
      tipo: "ENTRADA",
      cantidad,
      ...(fecha === null ? {} : { fecha }),
    };

    const { data: movimiento, error: insertError } = await supabase
      .from("movimiento_inventario")
      .insert(carga)
      .select("*")
      .single();

    if (insertError !== null || movimiento === null) {
      throw new Error(`Error al registrar la entrada: ${insertError?.message ?? "sin fila devuelta"}`);
    }

    return created(
      { movimiento: movimiento as MovimientoInventarioRow },
      "Entrada registrada"
    );
  } catch (error) {
    return handleError(error);
  }
});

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
 * Reads the quantity: a strictly positive integer.
 *
 * A fractional quantity is rejected rather than rounded, for the same reason as
 * in `registrar-salida`.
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

/**
 * Reads the optional movement date.
 *
 * Validated as `YYYY-MM-DD` here so a typo becomes a 400 with a clear message
 * instead of a PostgREST `22P02` from the timestamptz cast. An absent or blank
 * value means "now()", which is what the database will stamp.
 *
 * The pattern is a shape check, not a calendar check: PostgreSQL is the
 * authority on whether `2026-02-31` is a real date and will reject it with
 * `22P02`, which `handleError` already maps to a 400.
 */
function parseFechaOpcional(valor: unknown): string | null {
  if (valor === undefined || valor === null) {
    return null;
  }

  if (typeof valor !== "string" || valor.trim().length === 0) {
    return null;
  }

  const fecha = valor.trim();

  if (!/^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?/.test(fecha)) {
    throw HttpError.badRequest("Datos inválidos", [
      "La fecha debe tener el formato AAAA-MM-DD.",
    ]);
  }

  return fecha;
}

/** Coerces a numeric string; leaves every other value untouched. */
function normalizarNumero(valor: unknown): unknown {
  if (typeof valor === "string" && valor.trim().length > 0) {
    return Number(valor);
  }

  return valor;
}