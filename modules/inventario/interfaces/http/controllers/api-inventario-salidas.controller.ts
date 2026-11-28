/**
 * `POST /api/inventario/salidas` - append a SALIDA to the stock ledger.
 *
 * ADMIN only, and the counterpart of `/api/inventario/entradas`.
 *
 * The 409 for insufficient stock is raised by the service, not here, because the
 * balance is derived from the ledger and only the service knows how to compute
 * it. Because stock is a derived value rather than a stored one, "stock never goes
 * negative" holds by construction: the only way to subtract is to append a SALIDA,
 * and a SALIDA larger than the current balance is refused.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { InventarioService } from "@/inventario/application/use-cases/inventario.service";
import {
  SupabaseInventarioRepository,
  SupabaseRepuestoRepository,
} from "@/inventario/infrastructure/repositories/supabase-repuesto-inventario.adapter";
import { created } from "@/lib/utils/response";
import { MovimientoInventarioCreateSchema } from "@/lib/validations";

import { parseBody } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const inventario = new InventarioService(
  new SupabaseInventarioRepository(),
  new SupabaseRepuestoRepository()
);

/**
 * Body of a SALIDA.
 *
 * Same reasoning as the ENTRADA endpoint: `tipo` is accepted when present, and
 * the service rejects a value that contradicts the endpoint.
 */
const SalidaSchema = MovimientoInventarioCreateSchema;

export async function POST(request: NextRequest) {
  try {
    requireAdmin(await getUser(request));

    const input = parseBody(SalidaSchema, await request.json(), "No se pudo registrar la salida");
    const movimiento = await inventario.registrarSalida(input);

    return created(movimiento, "Salida de inventario registrada");
  } catch (error) {
    return handleApiError(error);
  }
}
