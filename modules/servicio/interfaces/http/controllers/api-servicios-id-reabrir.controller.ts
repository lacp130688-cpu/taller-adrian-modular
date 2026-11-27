/**
 * `POST /api/servicios/[id]/reabrir` - reabre una orden concluida.
 *
 * Contraparte de `/concluir`: como reabrir tambien es una transicion de estado
 * (y no una edicion de campos), tiene su propia ruta. El body no se lee.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { ServicioService } from "@/application/use-cases";
import { SupabaseServicioRepository } from "@/servicio/infrastructure/repositories/supabase-servicio.adapter";
import { SupabaseCitaRepository, SupabaseVehiculosParaCita } from "@/cita/infrastructure/repositories/supabase-cita.adapter";
import { SupabaseRepuestoRepository, SupabaseInventarioRepository } from "@/inventario/infrastructure/repositories/supabase-repuesto-inventario.adapter";
import { ok } from "@/lib/utils/response";

import { parseIdParam } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const servicios = new ServicioService(
  new SupabaseServicioRepository(),
  new SupabaseVehiculosParaCita(),
  new SupabaseRepuestoRepository(),
  new SupabaseInventarioRepository(),
  new SupabaseCitaRepository()
);

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del servicio");
    const servicio = await servicios.reabrir(id);

    return ok(servicio, "Trabajo reabierto");
  } catch (error) {
    return handleApiError(error);
  }
}
