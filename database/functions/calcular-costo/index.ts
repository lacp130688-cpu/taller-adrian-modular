/**
 * `GET /functions/v1/calcular-costo?id_servicio=N` - cost breakdown of a service
 * order.
 *
 * Computes the same figures as `GET /api/servicios/[id]/costo`, with the same
 * rule that matters: the totals come from the FROZEN `consumo.precio_unitario`,
 * never from the current `repuesto_insumo.precio_venta`. Re-reading the
 * catalogue at request time would let a price change rewrite a historical total,
 * which is precisely what the frozen column exists to prevent (rules 21, 22).
 *
 * It is a GET and not a POST because the breakdown is idempotent and free of side
 * effects, so a client may cache it.
 *
 * Access: any authenticated caller. Computing a cost is a read; the ADMIN-only
 * endpoints are the two that write to the ledger. Row level visibility is
 * enforced by the database policies.
 */
import { serve } from "jsr:@supabase/functions-js/edge-runtime.d.ts";

import { getUser, requireAuth } from "../_shared/auth.ts";
import { handleOptions } from "../_shared/cors.ts";
import { createDbClient } from "../_shared/db.ts";
import type { ConsumoRow } from "../_shared/db.ts";
import { handleError, HttpError, ok } from "../_shared/response.ts";

/** Cost breakdown of a service order. */
interface CostoServicio {
  id_servicio: number;
  /** Labor cost as stored on the service order. */
  mano_obra: number;
  /** Sum of `cantidad * precio_unitario` over every consumption line. */
  total_materiales: number;
  /** `mano_obra + total_materiales`. */
  total_servicio: number;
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
    const idServicio = leerIdObligatorio(url.searchParams, "id_servicio");

    const supabase = createDbClient();

    const { data: servicio, error: servicioError } = await supabase
      .from("servicio_mecanico")
      .select("*")
      .eq("id", idServicio)
      .maybeSingle();

    if (servicioError !== null) {
      throw new Error(`Error al cargar el servicio: ${servicioError.message}`);
    }

    if (servicio === null) {
      throw HttpError.notFound("Servicio no encontrado", [
        `No existe un servicio con el id ${idServicio}.`,
      ]);
    }

    const { data: consumos, error: consumosError } = await supabase
      .from("consumo")
      .select("*")
      .eq("id_servicio", idServicio);

    if (consumosError !== null) {
      throw new Error(`Error al cargar los consumos: ${consumosError.message}`);
    }

    const totalMateriales = calcularTotalMateriales(consumos ?? []);

    const costo: CostoServicio = {
      id_servicio: servicio.id,
      mano_obra: servicio.mano_obra,
      total_materiales: totalMateriales,
      total_servicio: calcularTotalServicio(servicio.mano_obra, totalMateriales),
    };

    return ok(costo, "Costo calculado");
  } catch (error) {
    return handleError(error);
  }
});

// ---------------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------------

/**
 * Rounds to two decimals, half away from zero.
 *
 * Mirrors `redondearMoneda` in `lib/utils/costos.ts`. Duplicated rather than
 * imported because that module reaches `lib/` through the `@/` alias, which
 * Deno cannot resolve. `Number.EPSILON` nudges values such as `1.005` that sit
 * just below the representable midpoint.
 */
function redondearMoneda(valor: number): number {
  if (!Number.isFinite(valor)) {
    return 0;
  }

  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

/**
 * Total cost of the materials applied to a service order.
 *
 * An order with no consumption lines totals `0`, not `null`: "no materials" is a
 * real, billable situation (labor only), not a missing value.
 */
function calcularTotalMateriales(consumos: ConsumoRow[]): number {
  const total = consumos.reduce(
    (acumulado, consumo) => acumulado + consumo.cantidad * consumo.precio_unitario,
    0
  );

  return redondearMoneda(total);
}

/** `mano_obra + total_materiales`, rounded once more to kill float dust. */
function calcularTotalServicio(manoObra: number, totalMateriales: number): number {
  return redondearMoneda(manoObra + totalMateriales);
}

// ---------------------------------------------------------------------------
// Query string parsing
// ---------------------------------------------------------------------------

/**
 * Reads the mandatory `id_servicio` query parameter.
 *
 * Required here (unlike the optional filters of `consultar-stock`) because
 * without it there is no subject for the computation. Missing is a 400, not a
 * 404: nothing was addressed, rather than something that does not exist.
 */
function leerIdObligatorio(params: URLSearchParams, clave: string): number {
  const bruto = params.get(clave);
  const rechazo = `El parámetro ${clave} es obligatorio y debe ser un número entero positivo.`;

  if (bruto === null || bruto.trim().length === 0) {
    throw HttpError.badRequest("Parámetro inválido", [rechazo]);
  }

  const valor = Number(bruto.trim());

  if (!Number.isSafeInteger(valor) || valor <= 0) {
    throw HttpError.badRequest("Parámetro inválido", [rechazo]);
  }

  return valor;
}