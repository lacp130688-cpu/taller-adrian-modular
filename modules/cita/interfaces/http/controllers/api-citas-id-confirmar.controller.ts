/**
 * `POST /api/citas/[id]/confirmar` - the admin confirms on the customer's
 * behalf (the customer called the workshop, for instance).
 *
 * ADMIN only, and not scoped to a customer: the admin already sees every
 * appointment, so the id is the whole input. The body is empty, like the
 * customer route.
 *
 * The service answers 404 for a missing appointment and 409 for a cancelled or
 * attended one; there is no state to validate here.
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
import { ok } from "@/lib/utils/response";

import { parseIdParam } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const citas = new CitaService(
  new SupabaseCitaRepository(),
  new SupabaseVehiculosParaCita(),
  new SupabaseBloqueosParaCita(),
  new SupabaseServiciosParaCita()
);

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id de la cita");
    const cita = await citas.confirmar(id);

    return ok(cita, "Cita confirmada");
  } catch (error) {
    return handleApiError(error);
  }
}
