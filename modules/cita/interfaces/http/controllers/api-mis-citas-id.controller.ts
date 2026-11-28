/**
 * `GET|PATCH|DELETE /api/mis-citas/[id]` - one appointment of the caller.
 *
 * SECURITY DECISION: 404, NOT 403, FOR AN APPOINTMENT THAT IS NOT YOURS.
 * Same reasoning as `/api/mis-vehiculos/[id]`: a 403 would confirm the id
 * exists, and appointment ids are dense integers, so the endpoint would become
 * a scanner that maps ids to accounts. "Not yours" and "does not exist" are one
 * identical message (`Cita no encontrada`) so the two cases cannot be told
 * apart from outside.
 *
 * PATCH accepts ONLY `fecha`, `hora`, `descripcion` and `duracion_minutos`.
 * `estado` (the mechanic's state machine) and `id_vehiculo` (which would move
 * the appointment to a vehicle the ownership check never saw) are rejected with
 * a 400 by `CitaService.actualizarDeCliente`. The slot rules still run on the
 * EFFECTIVE values, so a customer cannot dodge a double booking by rescheduling
 * through this route.
 */
import { NextRequest } from "next/server";

import { requireClienteId } from "@/lib/auth/own";
import { handleApiError } from "@/lib/errors/error-handler";
import { CitaService } from "@/cita/application/use-cases/cita.service";
import {
  SupabaseBloqueosParaCita,
  SupabaseCitaRepository,
  SupabaseServiciosParaCita,
  SupabaseVehiculosParaCita,
} from "@/cita/infrastructure/repositories/supabase-cita.adapter";
import { noContent, ok } from "@/lib/utils/response";
import { CitaMecanicaUpdateSchema } from "@/lib/validations";

import { parseBody, parseIdParam } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const citas = new CitaService(
  new SupabaseCitaRepository(),
  new SupabaseVehiculosParaCita(),
  new SupabaseBloqueosParaCita(),
  new SupabaseServiciosParaCita()
);

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const idCliente = await requireClienteId(request);
    const id = parseIdParam(params.id, "id de la cita");
    const cita = await citas.obtenerDeCliente(idCliente, id);

    return ok(cita, "Cita obtenida");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const idCliente = await requireClienteId(request);
    const id = parseIdParam(params.id, "id de la cita");
    const input = parseBody(CitaMecanicaUpdateSchema, await request.json());
    const cita = await citas.actualizarDeCliente(idCliente, id, input);

    return ok(cita, "Cita actualizada");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const idCliente = await requireClienteId(request);
    const id = parseIdParam(params.id, "id de la cita");
    await citas.eliminarDeCliente(idCliente, id);

    return noContent();
  } catch (error) {
    return handleApiError(error);
  }
}
