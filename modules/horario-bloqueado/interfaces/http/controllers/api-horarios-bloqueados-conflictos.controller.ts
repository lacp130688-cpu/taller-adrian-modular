/**
 * `GET /api/horarios-bloqueados/conflictos` - advisory check before blocking.
 *
 * WHY IT EXISTS
 * A block does NOT cancel the appointments already booked inside its range: it
 * only stops new ones. That is the right behaviour (closing the workshop must
 * not silently destroy the agenda), but it is also a trap - the admin can close
 * a range believing the day is free while three customers are still expected.
 * This endpoint answers "which appointments would stay inside this range?" so
 * the panel can warn BEFORE saving.
 *
 * WHY NOT A 409 ON CREATE
 * Rejecting the block would force the admin to cancel appointments first just
 * to close the shop. The conflict is information, not an error.
 *
 * ADMIN only, like the rest of the agenda endpoints: appointment data is not
 * public.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { HorarioBloqueadoService } from "@/horario-bloqueado/application/use-cases/horario-bloqueado.service";
import { SupabaseHorarioBloqueadoRepository } from "@/horario-bloqueado/infrastructure/repositories/supabase-horario-bloqueado.adapter";
import { SupabaseCitasParaBloqueo } from "@/horario-bloqueado/infrastructure/repositories/supabase-citas-para-bloqueo.adapter";
import { CitaRepository } from "@/cita/infrastructure/persistence/cita.repository";
import { ok } from "@/lib/utils/response";
import { HorarioBloqueadoConflictosQuerySchema } from "@/lib/validations";

import { parseBody } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const bloqueos = new HorarioBloqueadoService(new SupabaseHorarioBloqueadoRepository(), new SupabaseCitasParaBloqueo(new CitaRepository()));

export async function GET(request: NextRequest) {
  try {
    requireAdmin(await getUser(request));

    const searchParams = new URL(request.url).searchParams;

    // The three coordinates are required; `parseBody` gives the field-level
    // Spanish details a plain `safeParse` would lose.
    const rango = parseBody(
      HorarioBloqueadoConflictosQuerySchema,
      {
        fecha: searchParams.get("fecha"),
        hora_inicio: searchParams.get("hora_inicio"),
        hora_fin: searchParams.get("hora_fin"),
      },
      "Los datos del rango no son válidos"
    );

    const conflictos = await bloqueos.conflictosDeBloqueo(rango);

    return ok(conflictos, "Conflictos del bloqueo obtenidos");
  } catch (error) {
    return handleApiError(error);
  }
}
