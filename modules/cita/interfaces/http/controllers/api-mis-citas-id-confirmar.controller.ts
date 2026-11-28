/**
 * `POST /api/mis-citas/[id]/confirmar` - the customer confirms attendance.
 *
 * A dedicated route because confirming is a different intent from editing: the
 * body is empty, the only input is the appointment id, and the answer is the
 * updated appointment. Keeping it off `PATCH /api/mis-citas/[id]` also keeps
 * `confirmada_en` out of the fields a customer can write directly.
 *
 * SECURITY: ownership is resolved by `CitaService.confirmarDeCliente`, which
 * reuses the same 404 as every other self-service read. "Not yours" and "does
 * not exist" stay indistinguishable, as explained in `../route.ts`.
 */
import { NextRequest } from "next/server";

import { requireClienteId } from "@/lib/auth/own";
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
    const idCliente = await requireClienteId(request);
    const id = parseIdParam(params.id, "id de la cita");
    const cita = await citas.confirmarDeCliente(idCliente, id);

    return ok(cita, "Cita confirmada");
  } catch (error) {
    return handleApiError(error);
  }
}
