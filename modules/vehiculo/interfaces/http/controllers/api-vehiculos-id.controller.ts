/**
 * `GET|PATCH|DELETE /api/vehiculos/[id]`.
 *
 * The model year travels as `anio` on the wire, matching the `anio` column: the
 * schema, the repository and this route all speak the same identifier, so there
 * is no translation layer to keep in sync.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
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
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del vehículo");
    const vehiculo = await vehiculos.obtener(id);

    return ok(vehiculo, "Vehículo obtenido");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del vehículo");
    const input = parseBody(VehiculoUpdateSchema, await request.json());
    const vehiculo = await vehiculos.actualizar(id, input);

    return ok(vehiculo, "Vehículo actualizado");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del vehículo");
    await vehiculos.eliminar(id);

    return noContent();
  } catch (error) {
    return handleApiError(error);
  }
}
