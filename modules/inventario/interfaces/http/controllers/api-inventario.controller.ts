/**
 * `GET /api/inventario` - the whole catalogue with derived stock.
 *
 * ROLE SPLIT IN THIS SUBTREE
 * Reads accept ADMIN and CLIENTE ("los usuarios podrán consultar el stock"), while
 * every write is ADMIN only. `requireRole` is used rather than `requireAdmin`
 * here, and the difference is not cosmetic: a CLIENTE account that reaches this
 * route sees availability and prices, which the spec grants it, and sees nothing
 * it could use to alter the ledger.
 *
 * WHY NOT PAGINATED
 * The service builds the whole snapshot in one pass - it reads the ledger once and
 * groups it in memory rather than issuing one query per part. That is the whole
 * point of the design, and paging it would undo it while making the response shape
 * inconsistent with every other list endpoint. A workshop catalogue is hundreds of
 * items, not millions; `listar()` also means the caller never has to join two
 * responses to know a part's stock.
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

export const dynamic = "force-dynamic";

const inventario = new InventarioService(
  new SupabaseInventarioRepository(),
  new SupabaseRepuestoRepository()
);

export async function GET(request: NextRequest) {
  try {
    requireRole(await getUser(request), ["ADMIN", "CLIENTE"]);

    const items = await inventario.listar();

    return ok(items, "Inventario obtenido");
  } catch (error) {
    return handleApiError(error);
  }
}
