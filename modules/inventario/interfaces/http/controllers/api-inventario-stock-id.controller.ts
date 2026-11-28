/**
 * `GET /api/inventario/stock/[id]` - availability of one part.
 *
 * The single-item version of `GET /api/inventario`: one part, its derived stock
 * and the `stock_bajo` reorder flag. It reads the balance straight from the ledger
 * for that part instead of rebuilding the whole snapshot, so the cost is one part
 * rather than the entire catalogue.
 *
 * `id` is the id of the catalogue row, named `id_repuesto` in the payload the
 * service returns - the URL segment follows the REST convention and the body
 * follows the ledger's foreign key, and the mismatch is deliberate on both sides.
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
import { ok } from "@/lib/utils/response";

import { parseIdParam } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const inventario = new InventarioService(
  new SupabaseInventarioRepository(),
  new SupabaseRepuestoRepository()
);

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireRole(await getUser(request), ["ADMIN", "CLIENTE"]);

    const id = parseIdParam(params.id, "id del repuesto");
    const stock = await inventario.stockRepuesto(id);

    return ok(stock, "Stock del repuesto obtenido");
  } catch (error) {
    return handleApiError(error);
  }
}
