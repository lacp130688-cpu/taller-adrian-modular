/**
 * `GET|PATCH|DELETE /api/horarios-bloqueados/[id]`.
 *
 * ADMIN only, same rationale as the collection route. The service validates the
 * MERGED range (`stored + payload`) before writing, so a partial update can
 * never collapse or invert `hora_inicio`/`hora_fin`.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { HorarioBloqueadoService } from "@/horario-bloqueado/application/use-cases/horario-bloqueado.service";
import { SupabaseHorarioBloqueadoRepository } from "@/horario-bloqueado/infrastructure/repositories/supabase-horario-bloqueado.adapter";
import { SupabaseCitasParaBloqueo } from "@/horario-bloqueado/infrastructure/repositories/supabase-citas-para-bloqueo.adapter";
import { CitaRepository } from "@/cita/infrastructure/persistence/cita.repository";
import { noContent, ok } from "@/lib/utils/response";
import { HorarioBloqueadoUpdateSchema } from "@/lib/validations";

import { parseBody, parseIdParam } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const bloqueos = new HorarioBloqueadoService(new SupabaseHorarioBloqueadoRepository(), new SupabaseCitasParaBloqueo(new CitaRepository()));

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del bloqueo");
    const bloqueo = await bloqueos.obtener(id);

    return ok(bloqueo, "Horario bloqueado obtenido");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del bloqueo");
    const input = parseBody(HorarioBloqueadoUpdateSchema, await request.json());
    const bloqueo = await bloqueos.actualizar(id, input);

    return ok(bloqueo, "Horario bloqueado actualizado");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del bloqueo");
    await bloqueos.eliminar(id);

    return noContent();
  } catch (error) {
    return handleApiError(error);
  }
}
