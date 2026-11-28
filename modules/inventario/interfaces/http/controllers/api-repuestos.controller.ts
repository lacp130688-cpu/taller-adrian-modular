/**
 * `GET /api/repuestos` and `POST /api/repuestos`.
 *
 * The catalogue is ADMIN only even though it is a read: prices and cost margins
 * are business data, and this route returns the raw row including
 * `precio_compra`.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { ApiError } from "@/lib/errors/api-error";
import { handleApiError } from "@/lib/errors/error-handler";
import { RepuestoService } from "@/inventario/application/use-cases/repuesto.service";
import { SupabaseRepuestoRepository } from "@/inventario/infrastructure/repositories/supabase-repuesto-inventario.adapter";
import { TIPOS_REPUESTO, type TipoRepuesto } from "@/types/api";
import { parsePagination } from "@/lib/utils/pagination";
import { created, ok } from "@/lib/utils/response";
import { RepuestoInsumoCreateSchema } from "@/lib/validations";

import { parseBody, toPaginatedData } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const repuestos = new RepuestoService(new SupabaseRepuestoRepository());

export async function GET(request: NextRequest) {
  try {
    requireAdmin(await getUser(request));

    const searchParams = new URL(request.url).searchParams;
    const paginacion = parsePagination(searchParams);

    // Optional category filter. Validated here (not in the schema) because it is
    // a query parameter, not a body field; the response shape is unchanged.
    const tipoParam = searchParams.get("tipo");
    let tipo: TipoRepuesto | undefined;

    if (tipoParam !== null) {
      if (!(TIPOS_REPUESTO as readonly string[]).includes(tipoParam)) {
        throw ApiError.badRequest("Tipo de repuesto inválido", [
          `Los tipos permitidos son: ${TIPOS_REPUESTO.join(", ")}.`,
        ]);
      }

      tipo = tipoParam as TipoRepuesto;
    }

    const pagina = await repuestos.listar(paginacion, tipo);

    return ok(toPaginatedData(pagina, paginacion), "Repuestos obtenidos");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    requireAdmin(await getUser(request));

    const input = parseBody(RepuestoInsumoCreateSchema, await request.json());
    const repuesto = await repuestos.crear(input);

    return created(repuesto, "Repuesto creado");
  } catch (error) {
    return handleApiError(error);
  }
}
