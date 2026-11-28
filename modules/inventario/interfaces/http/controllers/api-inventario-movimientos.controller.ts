/**
 * `GET /api/inventario/movimientos` - the stock ledger, paged.
 *
 * `?id_repuesto=` narrows the ledger to one part; without it the whole ledger is
 * paged. This is the paged counterpart of `/api/repuestos/[id]/movimientos`, which
 * returns every entry for a single part and skips pagination.
 *
 * Readable by ADMIN and CLIENTE: an append-only ledger of quantities carries no
 * cost or margin data, and a customer asking "how much brake pad is left" is a
 * legitimate read.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireRole } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { InventarioService } from "@/inventario/application/use-cases/inventario.service";
import {
  SupabaseInventarioRepository,
  SupabaseRepuestoRepository,
} from "@/inventario/infrastructure/repositories/supabase-repuesto-inventario.adapter";
import { parsePagination } from "@/lib/utils/pagination";
import { ok } from "@/lib/utils/response";

import { parseOptionalIdQuery, toPaginatedData } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const inventario = new InventarioService(
  new SupabaseInventarioRepository(),
  new SupabaseRepuestoRepository()
);

export async function GET(request: NextRequest) {
  try {
    requireRole(await getUser(request), ["ADMIN", "CLIENTE"]);

    const searchParams = new URL(request.url).searchParams;
    const idRepuesto = parseOptionalIdQuery(searchParams, "id_repuesto", "id del repuesto");
    const paginacion = parsePagination(searchParams);

    const pagina = await inventario.listarMovimientos(paginacion, idRepuesto);

    return ok(toPaginatedData(pagina, paginacion), "Movimientos de inventario obtenidos");
  } catch (error) {
    return handleApiError(error);
  }
}
