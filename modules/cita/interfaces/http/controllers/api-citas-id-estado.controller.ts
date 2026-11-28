/**
 * `POST /api/citas/[id]/estado` - the appointment state transition.
 *
 * A dedicated route, and not just a PATCH, because "attend this appointment" and
 * "correct the description" are different intents. Keeping the transition on its
 * own path means a client, an audit log or a future business rule can reason
 * about state changes without having to diff arbitrary field updates.
 *
 * The body schema is local to this route on purpose: the shape is a bare
 * `{ estado }`, narrower than `CitaMecanicaUpdateSchema`, and widening the
 * shared validation barrel for one endpoint would couple them for no benefit.
 * The closed set still comes from `types/api.ts`, so it cannot drift.
 */
import { NextRequest } from "next/server";
import { z } from "zod";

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
import { ok } from "@/lib/utils/response";
import { CITA_ESTADOS } from "@/types/api";

import { parseBody, parseIdParam } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const citas = new CitaService(
  new SupabaseCitaRepository(),
  new SupabaseVehiculosParaCita(),
  new SupabaseBloqueosParaCita(),
  new SupabaseServiciosParaCita()
);

/** Body of a state transition: the new state, and nothing else. */
const CambioEstadoSchema = z
  .object({
    estado: z.enum(CITA_ESTADOS, {
      message: `El estado de la cita debe ser uno de: ${CITA_ESTADOS.join(", ")}`,
    }),
  })
  .strict();

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id de la cita");
    const { estado } = parseBody(CambioEstadoSchema, await request.json());

    const cita = await citas.cambiarEstado(id, estado);

    return ok(cita, "Estado de la cita actualizado");
  } catch (error) {
    return handleApiError(error);
  }
}
