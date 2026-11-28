/**
 * `GET /api/citas/alertas` - global appointment counters for the admin banner.
 *
 * WHY A SEPARATE ENDPOINT
 * The admin appointment list is paginated and filtered, so counting "all
 * appointments that are running late or starting soon" from its current page
 * would change with the page, the search box and the date filter. This route
 * answers the whole workshop instead, which is what the banner above the table
 * claims to show. Like `conteo`, it is a static segment next to `[id]`.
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

export const dynamic = "force-dynamic";

const citas = new CitaService(
  new SupabaseCitaRepository(),
  new SupabaseVehiculosParaCita(),
  new SupabaseBloqueosParaCita(),
  new SupabaseServiciosParaCita()
);

export async function GET(request: NextRequest) {
  try {
    requireAdmin(await getUser(request));

    const alertas = await citas.alertas();

    return ok(alertas, "Alertas de citas obtenidas");
  } catch (error) {
    return handleApiError(error);
  }
}
