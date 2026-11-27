/**
 * `POST /api/servicios/[id]/concluir` - cierra el trabajo de una orden.
 *
 * Ruta dedicada (y no un PATCH) porque "concluir el trabajo" es una transicion
 * de estado con reglas propias: congela la orden y habilita el recibo. El body
 * no se lee: `concluido_por` sale del usuario autenticado y `concluido_at` del
 * reloj del servidor, nunca del cliente.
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
    const user = await getUser(request);
    requireAdmin(user);

    const id = parseIdParam(params.id, "id del servicio");
    const servicio = await servicios.concluir(id, user);

    return ok(servicio, "Trabajo concluido");
  } catch (error) {
    return handleApiError(error);
  }
}
