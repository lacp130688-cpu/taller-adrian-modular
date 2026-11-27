/**
 * `GET /api/servicios/[id]/costo` - the cost breakdown of a service order.
 *
 * A GET that computes rather than reads, which is why it is worth being explicit
 * about: the totals come from the FROZEN `consumo.precio_unitario`, never from
 * the current catalogue price, so a price change never rewrites a historical
 * total. The service owns that decision; this route only forwards it.
 *
 * It is a GET and not a POST because the breakdown is idempotent and free of side
 * effects, so a client can cache it.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { ServicioService } from "@/application/use-cases";
import { SupabaseServicioRepository } from "@/servicio/infrastructure/repositories/supabase-servicio.adapter";
import { SupabaseCitaRepository, SupabaseVehiculosParaCita } from "@/cita/infrastructure/repositories/supabase-cita.adapter";
import { SupabaseRepuestoRepository, SupabaseInventarioRepository } from "@/inventario/infrastructure/repositories/supabase-repuesto-inventario.adapter";
import { ok } from "@/lib/utils/response";

import { parseIdParam } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const servicios = new ServicioService(
  new SupabaseServicioRepository(),
  new SupabaseVehiculosParaCita(),
  new SupabaseRepuestoRepository(),
  new SupabaseInventarioRepository(),
  new SupabaseCitaRepository()
);

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del servicio");
    const costo = await servicios.calcularCosto(id);

    return ok(costo, "Costo del servicio obtenido");
  } catch (error) {
    return handleApiError(error);
  }
}
