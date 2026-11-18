/**
 * `GET /api/vehiculos` and `POST /api/vehiculos`.
 *
 * `?id_cliente=` switches the endpoint into "vehicles of one customer" mode,
 * which returns a plain array via `listarPorCliente` instead of a page.
 *
 * That asymmetry is deliberate. A customer's fleet is a bounded set - a workshop
 * customer owns a handful of vehicles, not thousands - so paginating it would
 * only force the caller to loop. The paged mode exists for the workshop's own
 * "all vehicles" screen, which genuinely can grow.
 *
 * A missing customer is a 404 raised by the service, not an empty array: a typo
 * in the filter must not be indistinguishable from "this customer has no
 * vehicles".
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { VehiculoService } from "@/lib/services";
import { parsePagination } from "@/lib/utils/pagination";
import { created, ok } from "@/lib/utils/response";
import { VehiculoCreateSchema } from "@/lib/validations";

import { parseBody, parseOptionalIdQuery, toPaginatedData } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const vehiculos = new VehiculoService();

export async function GET(request: NextRequest) {
  try {
    requireAdmin(await getUser(request));

    const searchParams = new URL(request.url).searchParams;
    const idCliente = parseOptionalIdQuery(searchParams, "id_cliente", "id del cliente");

    if (idCliente !== undefined) {
      const delCliente = await vehiculos.listarPorCliente(idCliente);

      return ok(delCliente, "Vehículos del cliente obtenidos");
    }

    const paginacion = parsePagination(searchParams);
    const pagina = await vehiculos.listar(paginacion);

    return ok(toPaginatedData(pagina, paginacion), "Vehículos obtenidos");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    requireAdmin(await getUser(request));

    const input = parseBody(VehiculoCreateSchema, await request.json());
    const vehiculo = await vehiculos.crear(input);

    return created(vehiculo, "Vehículo creado");
  } catch (error) {
    return handleApiError(error);
  }
}
