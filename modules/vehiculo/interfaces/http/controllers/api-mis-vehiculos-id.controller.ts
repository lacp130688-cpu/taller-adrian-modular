/**
 * `GET|PATCH|DELETE /api/mis-vehiculos/[id]` - one vehicle of the caller.
 *
 * SECURITY DECISION: 404, NOT 403, FOR A VEHICLE THAT IS NOT YOURS.
 * A 403 would confirm that the id exists while refusing the operation, which
 * turns this endpoint into a scanner for other customers' vehicles (ids are
 * dense integers). A 404 for "somebody else's vehicle" and for "no such
 * vehicle" is one identical message, so the two cases are indistinguishable.
 * The cost is a slightly less precise error for a genuinely confusing case; the
 * benefit is that a customer cannot enumerate the workshop's fleet. Same
 * reasoning as `/api/mis-citas/[id]`.
 *
 * PATCH is restricted to `placa`, `marca`, `modelo`, `anio` and `color`:
 * `id_cliente` is rejected with a 400 (the vehicle cannot be handed to another
 * account) and `foto_url` is rejected by `.strict()` because it is not part of
 * `VehiculoCreateSchema` - photos keep flowing through
 * `POST /api/vehiculos/[id]/foto`, which has its own ownership rule.
 */
import { NextRequest } from "next/server";

import { requireClienteId } from "@/lib/auth/own";
import { handleApiError } from "@/lib/errors/error-handler";
import { VehiculoService } from "@/vehiculo/application/use-cases/vehiculo.service";
import { SupabaseVehiculoRepository } from "@/vehiculo/infrastructure/repositories/supabase-vehiculo.adapter";
import { ClienteRepository } from "@/cliente/infrastructure/persistence/cliente.repository";
import { SupabaseAlmacenamientoFotos } from "@/vehiculo/infrastructure/repositories/supabase-vehiculo-fotos.adapter";
import { noContent, ok } from "@/lib/utils/response";
import { VehiculoUpdateSchema } from "@/lib/validations";

import { parseBody, parseIdParam } from "@/app/api/_lib/route-helpers";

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
    const vehiculo = await vehiculos.obtenerDeCliente(idCliente, id);

    return ok(vehiculo, "Vehículo obtenido");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const idCliente = await requireClienteId(request);
    const id = parseIdParam(params.id, "id del vehículo");
    const input = parseBody(VehiculoUpdateSchema, await request.json());
    const vehiculo = await vehiculos.actualizarDeCliente(idCliente, id, input);

    return ok(vehiculo, "Vehículo actualizado");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const idCliente = await requireClienteId(request);
    const id = parseIdParam(params.id, "id del vehículo");
    await vehiculos.eliminarDeCliente(idCliente, id);

    return noContent();
  } catch (error) {
    return handleApiError(error);
  }
}
