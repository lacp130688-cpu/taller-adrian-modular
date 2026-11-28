/**
 * `GET /api/horarios-bloqueados/abastecimiento` and
 * `POST /api/horarios-bloqueados/abastecimiento`.
 *
 * ADMIN only, like the rest of the agenda-closure endpoints: these are the
 * mechanic's own purchases, not public data.
 *
 * WHY A SEPARATE ROUTE: `[id]` already owns one block by id, and
 * `/abastecimiento` would be swallowed by that dynamic segment if it were
 * modelled as a query parameter on the collection endpoint. A static segment
 * wins over `[id]` in the App Router, so the two coexist cleanly.
 *
 * `GET` answers the panel's polling question ("is there anything I should
 * register right now?"). `POST` is the explicit "ya los registré" that silences
 * the reminder until the next abastecimiento block.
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
import { AbastecimientoAtenderSchema } from "@/lib/validations";

import { parseBody } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const bloqueos = new HorarioBloqueadoService(new SupabaseHorarioBloqueadoRepository(), new SupabaseCitasParaBloqueo(new CitaRepository()));

export async function GET(request: NextRequest) {
  try {
    requireAdmin(await getUser(request));

    const pendientes = await bloqueos.recordatoriosAbastecimientoPendientes();

    return ok(pendientes, "Recordatorios de abastecimiento obtenidos");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    requireAdmin(await getUser(request));

    const { id } = parseBody(AbastecimientoAtenderSchema, await request.json());
    const bloqueo = await bloqueos.atenderRecordatorioAbastecimiento(id);

    return ok(bloqueo, "Recordatorio de abastecimiento marcado como atendido");
  } catch (error) {
    return handleApiError(error);
  }
}
