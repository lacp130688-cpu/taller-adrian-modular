/**
 * `GET /api/mis-vehiculos/[id]/historial` - full workshop history of ONE of the
 * caller's own vehicles.
 *
 * Same payload as the ADMIN variant `GET /api/vehiculos/[id]/historial`, but
 * gated by ownership instead of by role: the `idCliente` comes from the JWT via
 * `requireClienteId`, never from the path, and the vehicle is resolved through
 * `obtenerDeCliente` - the exact same method (and therefore the exact same
 * error) the sibling `GET /api/mis-vehiculos/[id]` uses.
 *
 * SECURITY DECISION: 404, NOT 403, FOR A VEHICLE THAT IS NOT YOURS.
 * Same reasoning as `/api/mis-vehiculos/[id]`: a 403 would confirm the id
 * exists, turning the endpoint into a scanner for other customers' vehicles
 * (ids are dense integers). "Not yours" and "does not exist" collapse into one
 * identical 404, so the two cases are indistinguishable from outside.
 *
 * The ownership check runs BEFORE `historial` so an id that is not the caller's
 * never reaches the history query at all.
 */
import { NextRequest } from "next/server";

import { requireClienteId } from "@/lib/auth/own";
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
    const idCliente = await requireClienteId(request);
    const id = parseIdParam(params.id, "id del vehículo");

    // Ownership gate: throws 404 with the same message as an unknown id when
    // the vehicle belongs to another customer.
    await vehiculos.obtenerDeCliente(idCliente, id);
    const historial = await vehiculos.historial(id);

    return ok(historial, "Historial del vehículo obtenido");
  } catch (error) {
    return handleApiError(error);
  }
}
