/**
 * `GET /api/repuestos/[id]/movimientos` - the ledger of one part.
 *
 * Returns a plain array, not a page: the service method behind it is
 * `listarMovimientos(idRepuesto)` and it already returns every entry for the part.
 * A client that needs one part's full history is inspecting a single item, and
 * paging that would hide entries behind a cursor it has no reason to hold.
 * The paged view over the whole ledger is `GET /api/inventario/movimientos`.
 *
 * A part that does not exist is a 404, not an empty array - the service checks
 * first on purpose, so a typo'd id cannot pass for "this part never moved".
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { RepuestoService } from "@/inventario/application/use-cases/repuesto.service";
import { SupabaseRepuestoRepository } from "@/inventario/infrastructure/repositories/supabase-repuesto-inventario.adapter";
import { ok } from "@/lib/utils/response";

import { parseIdParam } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const repuestos = new RepuestoService(new SupabaseRepuestoRepository());

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del repuesto");
    const movimientos = await repuestos.listarMovimientos(id);

    return ok(movimientos, "Movimientos del repuesto obtenidos");
  } catch (error) {
    return handleApiError(error);
  }
}
