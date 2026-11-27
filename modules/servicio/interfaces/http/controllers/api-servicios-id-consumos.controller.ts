/**
 * `GET|POST /api/servicios/[id]/consumos` - the materials applied to an order.
 *
 * POST is the most consequential write in the API: it inserts the consumption
 * line AND the matching SALIDA in the stock ledger, and it refuses the operation
 * with a 409 when the part does not have enough stock. All of that is the
 * service's job; this route validates the boundary and nothing else.
 *
 * The body schema lives in `_lib/consumo-validation.ts` - see the note there for
 * why it is not in the shared validation barrel.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { ServicioService } from "@/application/use-cases";
import { SupabaseServicioRepository } from "@/servicio/infrastructure/repositories/supabase-servicio.adapter";
import { SupabaseCitaRepository, SupabaseVehiculosParaCita } from "@/cita/infrastructure/repositories/supabase-cita.adapter";
import { SupabaseRepuestoRepository, SupabaseInventarioRepository } from "@/inventario/infrastructure/repositories/supabase-repuesto-inventario.adapter";
import { created, ok } from "@/lib/utils/response";

import { ConsumoRegistroSchema } from "@/app/api/_lib/consumo-validation";
import { parseBody, parseIdParam } from "@/app/api/_lib/route-helpers";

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
    const consumos = await servicios.listarConsumos(id);

    return ok(consumos, "Consumos del servicio obtenidos");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del servicio");
    const input = parseBody(ConsumoRegistroSchema, await request.json());

    const consumo = await servicios.registrarConsumo(id, input);

    return created(consumo, "Consumo registrado");
  } catch (error) {
    return handleApiError(error);
  }
}
