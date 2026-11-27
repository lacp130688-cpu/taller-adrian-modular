/**
 * `GET /api/servicios` and `POST /api/servicios`.
 *
 * Service orders are the money record of the workshop: the cost breakdown is
 * derived from the consumptions attached to them, so both the list and the create
 * route are ADMIN only.
 *
 * `?estado=pendiente|atendida` filters by the order's derived lifecycle, which is
 * NOT a column: see `SERVICIO_ESTADOS_FILTRO`. As in `GET /api/citas`, an unknown
 * value is a 400 and never a silently ignored filter.
 */
import { NextRequest } from "next/server";
import { z } from "zod";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { ServicioService } from "@/application/use-cases";
import { SupabaseServicioRepository } from "@/servicio/infrastructure/repositories/supabase-servicio.adapter";
import { SupabaseCitaRepository, SupabaseVehiculosParaCita } from "@/cita/infrastructure/repositories/supabase-cita.adapter";
import { SupabaseRepuestoRepository, SupabaseInventarioRepository } from "@/inventario/infrastructure/repositories/supabase-repuesto-inventario.adapter";
import { parsePagination } from "@/lib/utils/pagination";
import { created, ok } from "@/lib/utils/response";
import { ServicioMecanicoCreateSchema } from "@/lib/validations";
import { SERVICIO_ESTADOS_FILTRO, type ServicioEstadoFiltro } from "@/types/api";

import { parseBody, parseEnumQuery, toPaginatedData } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const servicios = new ServicioService(
  new SupabaseServicioRepository(),
  new SupabaseVehiculosParaCita(),
  new SupabaseRepuestoRepository(),
  new SupabaseInventarioRepository(),
  new SupabaseCitaRepository()
);

/** Query filter for `?estado=`, closed set plus a Spanish message. */
const ServicioEstadoSchema = z.enum(SERVICIO_ESTADOS_FILTRO, {
  message: `El estado de la orden debe ser uno de: ${SERVICIO_ESTADOS_FILTRO.join(", ")}`,
});

export async function GET(request: NextRequest) {
  try {
    requireAdmin(await getUser(request));

    const searchParams = new URL(request.url).searchParams;
    const estado: ServicioEstadoFiltro | undefined = parseEnumQuery(
      searchParams,
      "estado",
      ServicioEstadoSchema
    );
    const paginacion = parsePagination(searchParams);

    const pagina = await servicios.listar(paginacion, estado);

    return ok(toPaginatedData(pagina, paginacion), "Servicios obtenidos");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    requireAdmin(await getUser(request));

    const input = parseBody(ServicioMecanicoCreateSchema, await request.json());
    const servicio = await servicios.crear(input);

    return created(servicio, "Servicio creado");
  } catch (error) {
    return handleApiError(error);
  }
}
