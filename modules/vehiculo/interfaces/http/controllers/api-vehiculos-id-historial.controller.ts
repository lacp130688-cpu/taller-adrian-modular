/**
 * `GET /api/vehiculos/[id]/historial`.
 *
 * The vehicle, its appointments, its service orders and the materials those
 * orders consumed. ADMIN only: an appointment carries a description of what the
 * customer complained about, which is not something a CLIENTE account sees for
 * somebody else's vehicle.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { VehiculoService } from "@/vehiculo/application/use-cases/vehiculo.service";
import { SupabaseVehiculoRepository } from "@/vehiculo/infrastructure/repositories/supabase-vehiculo.adapter";
import { ClienteRepository } from "@/cliente/infrastructure/persistence/cliente.repository";
import { SupabaseAlmacenamientoFotos } from "@/vehiculo/infrastructure/repositories/supabase-vehiculo-fotos.adapter";
import { ok } from "@/lib/utils/response";

import { parseIdParam } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const vehiculos = new VehiculoService(
  new SupabaseVehiculoRepository(),
  new ClienteRepository(),
  new SupabaseAlmacenamientoFotos()
);

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del vehículo");
    const historial = await vehiculos.historial(id);

    return ok(historial, "Historial del vehículo obtenido");
  } catch (error) {
    return handleApiError(error);
  }
}
