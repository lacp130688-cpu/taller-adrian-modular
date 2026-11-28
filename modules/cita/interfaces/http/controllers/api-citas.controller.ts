/**
 * `GET /api/citas` and `POST /api/citas`.
 *
 * `?estado=PROGRAMADA|ATENDIDA|CANCELADA` is validated against the closed set
 * before the query runs. An unknown value is a 400, never a silently ignored
 * filter: answering with every appointment when the caller asked for the
 * scheduled ones is the kind of bug that survives a long time in production.
 *
 * The state set is imported from `types/api.ts`, the single source of truth the
 * service and the zod schemas also use, so the three cannot drift apart.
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
import { parsePagination } from "@/lib/utils/pagination";
import { created, ok } from "@/lib/utils/response";
import { CitaMecanicaCreateSchema } from "@/lib/validations";
import { CITA_ESTADOS, type CitaEstado } from "@/types/api";
import { esFechaReal } from "@/lib/utils/horario";

import { parseBody, parseBusquedaQuery, parseEnumQuery, toPaginatedData } from "@/app/api/_lib/route-helpers";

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

/**
 * Query filter for `?fecha=`, `YYYY-MM-DD` only.
 *
 * A malformed date is a 400 and never a silently dropped filter: answering with
 * every appointment when the caller asked for one day is the same class of bug
 * the `?estado=` filter already guards against.
 *
 * NOTE: unlike a WRITE, this filter accepts past dates on purpose. The admin
 * must be able to look up yesterday's appointments; rejecting past dates here
 * would make the history unsearchable.
 */
const CitaFechaQuerySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha debe tener el formato YYYY-MM-DD")
  .refine(esFechaReal, "La fecha no existe en el calendario");

export async function GET(request: NextRequest) {
  try {
    requireAdmin(await getUser(request));

    const searchParams = new URL(request.url).searchParams;
    const estado: CitaEstado | undefined = parseEnumQuery(searchParams, "estado", CitaEstadoSchema);
    const fecha = parseEnumQuery(searchParams, "fecha", CitaFechaQuerySchema);
    const buscar = parseBusquedaQuery(searchParams);
    const paginacion = parsePagination(searchParams);

    const pagina = await citas.listar(paginacion, estado, buscar, fecha);
    const { canceladasAutomaticamente, ...paginado } = pagina;

    // `canceladasAutomaticamente` travels next to `data`/`meta` (not inside
    // them) so the generic paginated shape stays untouched: the panel reads it
    // to explain a CANCELADA row the admin never cancelled.
    return ok(
      { ...toPaginatedData(paginado, paginacion), canceladasAutomaticamente },
      "Citas obtenidas"
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    requireAdmin(await getUser(request));

    const input = parseBody(CitaMecanicaCreateSchema, await request.json());
    const cita = await citas.crear(input);

    return created(cita, "Cita creada");
  } catch (error) {
    return handleApiError(error);
  }
}
