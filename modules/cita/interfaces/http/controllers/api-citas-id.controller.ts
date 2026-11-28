/**
 * `GET|PATCH|DELETE /api/citas/[id]`.
 *
 * The generic PATCH also accepts `estado`, and the service validates it against
 * the closed set exactly like the dedicated transition endpoint does - so the
 * state machine cannot be bypassed by calling this route instead of
 * `POST /api/citas/[id]/estado`.
 *
 * The payload returned is the appointment row alone. `obtenerConVehiculo` also
 * exists on the service for screens that need the plate and the owner in one
 * round trip; it is not exposed here because this route answers with the same
 * shape as `POST /api/citas`, and a detail endpoint should be opt-in per caller.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { CitaService } from "@/cita/application/use-cases/cita.service";
import {
  SupabaseBloqueosParaCita,
  SupabaseCitaRepository,
  SupabaseServiciosParaCita,
  SupabaseVehiculosParaCita,
} from "@/cita/infrastructure/repositories/supabase-cita.adapter";
import { noContent, ok } from "@/lib/utils/response";
import { CitaMecanicaUpdateSchema } from "@/lib/validations";

import { parseBody, parseIdParam } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const citas = new CitaService(
  new SupabaseCitaRepository(),
  new SupabaseVehiculosParaCita(),
  new SupabaseBloqueosParaCita(),
  new SupabaseServiciosParaCita()
);

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id de la cita");
    const cita = await citas.obtener(id);

    return ok(cita, "Cita obtenida");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id de la cita");
    const input = parseBody(CitaMecanicaUpdateSchema, await request.json());
    const cita = await citas.actualizar(id, input);

    return ok(cita, "Cita actualizada");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id de la cita");
    await citas.eliminar(id);

    return noContent();
  } catch (error) {
    return handleApiError(error);
  }
}
