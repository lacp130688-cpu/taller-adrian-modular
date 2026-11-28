/**
 * `GET /api/horarios-bloqueados` and `POST /api/horarios-bloqueados`.
 *
 * ADMIN only: these are the mechanic's own agenda closures, so a CLIENTE must
 * not be able to open or read them through this endpoint (the day's EFFECT on
 * availability is public through `GET /api/citas/disponibilidad`, which is the
 * read the frontend actually needs).
 *
 * A duplicate `(fecha, hora_inicio)` raises the UNIQUE constraint in the
 * database and `handleApiError` turns `23505` into a 409 - i.e. "that range is
 * already blocked", which is the right answer for a double submit.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { HorarioBloqueadoService } from "@/horario-bloqueado/application/use-cases/horario-bloqueado.service";
import { SupabaseHorarioBloqueadoRepository } from "@/horario-bloqueado/infrastructure/repositories/supabase-horario-bloqueado.adapter";
import { SupabaseCitasParaBloqueo } from "@/horario-bloqueado/infrastructure/repositories/supabase-citas-para-bloqueo.adapter";
import { CitaRepository } from "@/cita/infrastructure/persistence/cita.repository";
import { parsePagination } from "@/lib/utils/pagination";
import { created, ok } from "@/lib/utils/response";
import { HorarioBloqueadoCreateSchema } from "@/lib/validations";

import { parseBody, toPaginatedData } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const bloqueos = new HorarioBloqueadoService(new SupabaseHorarioBloqueadoRepository(), new SupabaseCitasParaBloqueo(new CitaRepository()));

export async function GET(request: NextRequest) {
  try {
    requireAdmin(await getUser(request));

    const paginacion = parsePagination(new URL(request.url).searchParams);
    const pagina = await bloqueos.listar(paginacion);

    return ok(toPaginatedData(pagina, paginacion), "Horarios bloqueados obtenidos");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    requireAdmin(await getUser(request));

    const input = parseBody(HorarioBloqueadoCreateSchema, await request.json());
    const bloqueo = await bloqueos.crear(input);

    return created(bloqueo, "Horario bloqueado creado");
  } catch (error) {
    return handleApiError(error);
  }
}
