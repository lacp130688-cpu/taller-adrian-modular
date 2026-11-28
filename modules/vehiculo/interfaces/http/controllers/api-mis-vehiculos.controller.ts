/**
 * `GET|POST /api/mis-vehiculos` - the caller's own fleet.
 *
 * WHY THIS ROUTE EXISTS NEXT TO `/api/vehiculos`
 * `GET /api/vehiculos` is ADMIN only and addresses vehicles by id or by
 * `?id_cliente=`. A CLIENTE must never pick either: the id would be theirs to
 * tamper with, and the filter would be a free probe over every customer in the
 * workshop. Here the owner is derived from the JWT (`cliente.auth_uid` via
 * `lib/auth/own.ts`), so there is no id to guess and no id to send - ownership
 * is structural, not a permission check the caller could forget to pass.
 *
 * `requireClienteId` answers 401 both for "no/invalid token" and for "CLIENTE
 * with no linked customer row": the two are indistinguishable from the outside
 * on purpose, and a client without a profile gets no hint that it exists as a
 * state (the actionable message lives in `PATCH /api/clientes/me`).
 *
 * POST lets a customer register their own vehicle so they can book an
 * appointment for it. `id_cliente` is injected by the SERVICE, after the body
 * is spread, so any value sent by the client is overwritten rather than trusted.
 */
import { NextRequest } from "next/server";

import { requireClienteId } from "@/lib/auth/own";
import { handleApiError } from "@/lib/errors/error-handler";
import { VehiculoService } from "@/vehiculo/application/use-cases/vehiculo.service";
import { SupabaseVehiculoRepository } from "@/vehiculo/infrastructure/repositories/supabase-vehiculo.adapter";
import { ClienteRepository } from "@/cliente/infrastructure/persistence/cliente.repository";
import { SupabaseAlmacenamientoFotos } from "@/vehiculo/infrastructure/repositories/supabase-vehiculo-fotos.adapter";
import { parsePagination } from "@/lib/utils/pagination";
import { created, ok } from "@/lib/utils/response";

import { toPaginatedData } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const vehiculos = new VehiculoService(
  new SupabaseVehiculoRepository(),
  new ClienteRepository(),
  new SupabaseAlmacenamientoFotos()
);

export async function GET(request: NextRequest) {
  try {
    const idCliente = await requireClienteId(request);

    const paginacion = parsePagination(new URL(request.url).searchParams);
    const pagina = await vehiculos.listarDeCliente(idCliente, paginacion);

    return ok(toPaginatedData(pagina, paginacion), "Mis vehículos obtenidos");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const idCliente = await requireClienteId(request);

    // Raw body on purpose: `VehiculoCreateSchema` requires `id_cliente`, and
    // the value that matters is the caller's - supplied by the service. Parsing
    // here would force the client to send a field the server is going to
    // overwrite anyway.
    const vehiculo = await vehiculos.crearParaCliente(idCliente, await request.json());

    return created(vehiculo, "Vehículo registrado");
  } catch (error) {
    return handleApiError(error);
  }
}
