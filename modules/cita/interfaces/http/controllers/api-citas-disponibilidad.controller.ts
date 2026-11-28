/**
 * `GET /api/citas/disponibilidad?fecha=YYYY-MM-DD` - free slots of one day.
 *
 * Authentication, but NOT admin-only: any verified token (ADMIN or CLIENTE) may
 * ask which slots are free, because the booking screen needs this list before
 * an appointment exists. Plain `getUser` is enough - no role assertion - so an
 * unauthenticated caller gets a 401 while both roles pass.
 *
 * `fecha` itself is validated inside `CitaService.disponibilidad`: the service
 * is the layer that owns the business contract, and parsing there (instead of
 * only here) means an internal caller cannot skip it either.
 *
 * The static `disponibilidad` segment wins over the sibling dynamic
 * `app/api/citas/[id]` segment in the App Router, so this never reaches
 * `parseIdParam`.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { handleApiError } from "@/lib/errors/error-handler";
import { CitaService } from "@/cita/application/use-cases/cita.service";
import {
  SupabaseBloqueosParaCita,
  SupabaseCitaRepository,
  SupabaseServiciosParaCita,
  SupabaseVehiculosParaCita,
} from "@/cita/infrastructure/repositories/supabase-cita.adapter";
import { ok } from "@/lib/utils/response";

export const dynamic = "force-dynamic";

const citas = new CitaService(
  new SupabaseCitaRepository(),
  new SupabaseVehiculosParaCita(),
  new SupabaseBloqueosParaCita(),
  new SupabaseServiciosParaCita()
);

export async function GET(request: NextRequest) {
  try {
    await getUser(request);

    const fecha = new URL(request.url).searchParams.get("fecha");
    const disponibilidad = await citas.disponibilidad(fecha);

    return ok(disponibilidad, "Disponibilidad obtenida");
  } catch (error) {
    return handleApiError(error);
  }
}
