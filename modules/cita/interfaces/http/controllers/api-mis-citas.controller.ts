/**
 * `GET|POST /api/mis-citas` - the caller's own appointments.
 *
 * Same rationale as `/api/mis-vehiculos`: `GET|POST /api/citas` is ADMIN only
 * and addresses vehicles by id, which a CLIENTE must never do. Here the owner
 * is derived from the JWT, so there is nothing to guess and nothing to tamper
 * with.
 *
 * GET resolves the caller's vehicle ids first and lets `CitaService` turn them
 * into an `id_vehiculo IN (...)` filter, so the page and `meta.total` are
 * computed by the database like every other list endpoint.
 *
 * POST reuses `CitaService.crear` for the slot rules (no double booking, no
 * blocked range) and adds ONE check in front of it: the `id_vehiculo` in the
 * body must belong to the caller. A vehicle that does not exist and a vehicle
 * that belongs to another customer both answer 404 "Vehículo no encontrado",
 * which is what keeps this endpoint from confirming which ids are real.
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
import { parsePagination } from "@/lib/utils/pagination";
import { created, ok } from "@/lib/utils/response";
import { CitaMecanicaCreateSchema } from "@/lib/validations";

import { parseBody, toPaginatedData } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const citas = new CitaService(
  new SupabaseCitaRepository(),
  new SupabaseVehiculosParaCita(),
  new SupabaseBloqueosParaCita(),
  new SupabaseServiciosParaCita()
);

export async function GET(request: NextRequest) {
  try {
    const idCliente = await requireClienteId(request);

    const paginacion = parsePagination(new URL(request.url).searchParams);
    const pagina = await citas.listarDeCliente(idCliente, paginacion);

    return ok(toPaginatedData(pagina, paginacion), "Mis citas obtenidas");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const idCliente = await requireClienteId(request);

    const input = parseBody(CitaMecanicaCreateSchema, await request.json());
    const cita = await citas.crearParaCliente(idCliente, input);

    return created(cita, "Cita creada");
  } catch (error) {
    return handleApiError(error);
  }
}
