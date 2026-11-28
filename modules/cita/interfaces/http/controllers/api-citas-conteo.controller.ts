/**
 * `GET /api/citas/conteo` - how many appointments, optionally per state.
 *
 * WHY A STATIC SEGMENT NEXT TO `[id]`
 * `conteo` lives in its own folder rather than being a branch of
 * `/api/citas/[id]`. The App Router ranks static segments above dynamic ones, so
 * this path wins over `[id]` and never has to be parsed as an id. Folding it into
 * `?formato=conteo` instead would have meant a free-form query string, which is
 * exactly the kind of thing a client ends up getting wrong.
 *
 * Without `?estado=` it answers the grand total; with it, the count for that one
 * state. When a caller wants the whole breakdown they make three requests, which
 * is acceptable for a dashboard widget and keeps the response trivially cacheable
 * per query.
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
import { CITA_ESTADOS, type CitaEstado } from "@/types/api";

import { parseEnumQuery } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const citas = new CitaService(
  new SupabaseCitaRepository(),
  new SupabaseVehiculosParaCita(),
  new SupabaseBloqueosParaCita(),
  new SupabaseServiciosParaCita()
);

/** Query filter for `?estado=`, closed set plus a Spanish message. */
const CitaEstadoSchema = z.enum(CITA_ESTADOS, {
  message: `El estado de la cita debe ser uno de: ${CITA_ESTADOS.join(", ")}`,
});

export async function GET(request: NextRequest) {
  try {
    requireAdmin(await getUser(request));

    const searchParams = new URL(request.url).searchParams;
    const estado: CitaEstado | undefined = parseEnumQuery(searchParams, "estado", CitaEstadoSchema);

    const total = estado === undefined ? await citas.contar() : await citas.contar(estado);

    return ok(
      {
        total,
        ...(estado === undefined ? {} : { estado }),
      },
      "Conteo de citas obtenido"
    );
  } catch (error) {
    return handleApiError(error);
  }
}
