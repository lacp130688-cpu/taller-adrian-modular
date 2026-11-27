/**
 * `GET|PATCH|DELETE /api/servicios/[id]`.
 *
 * `obtenerConDetalles` is available on the service for callers that need the
 * order together with its vehicle and materials in one round trip. It is not used
 * here on purpose: `GET /api/servicios/[id]` answers with the same row shape as
 * `POST /api/servicios`, and a caller who wants the expanded view already has two
 * dedicated routes for it - `/consumos` and `/costo`.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { ServicioService } from "@/application/use-cases";
import { SupabaseServicioRepository } from "@/servicio/infrastructure/repositories/supabase-servicio.adapter";
import { SupabaseCitaRepository, SupabaseVehiculosParaCita } from "@/cita/infrastructure/repositories/supabase-cita.adapter";
import { SupabaseRepuestoRepository, SupabaseInventarioRepository } from "@/inventario/infrastructure/repositories/supabase-repuesto-inventario.adapter";
import { noContent, ok } from "@/lib/utils/response";
import { ServicioMecanicoUpdateSchema } from "@/lib/validations";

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
    const servicio = await servicios.obtener(id);

    return ok(servicio, "Servicio obtenido");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del servicio");
    const input = parseBody(ServicioMecanicoUpdateSchema, await request.json());
    const servicio = await servicios.actualizar(id, input);

    return ok(servicio, "Servicio actualizado");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del servicio");
    await servicios.eliminar(id);

    return noContent();
  } catch (error) {
    return handleApiError(error);
  }
}
