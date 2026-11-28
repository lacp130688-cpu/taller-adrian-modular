/**
 * `POST /api/inventario/entradas` - append an ENTRADA to the stock ledger.
 *
 * ADMIN only. Stock is not a stored column - it is `sum(ENTRADA) - sum(SALIDA)`
 * over this ledger - so "adding stock" means appending a record, never updating a
 * row. There is therefore no PATCH or DELETE here: an entry is an accounting
 * record and a mistake is corrected by appending a compensating entry.
 *
 * WHY TWO ENDPOINTS INSTEAD OF ONE WITH `?tipo=`
 * The direction lives in the path, not in the body, because the service validates
 * them against each other: posting `{ tipo: "SALIDA" }` here is a client bug that
 * would otherwise be answered either by ignoring the field or by inverting the
 * movement. The service rejects that mismatch with a 400, and the split path makes
 * the intent impossible to express in the first place.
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
 * Body of an ENTRADA.
 *
 * `tipo` is accepted because the shared schema declares it, and the service
 * checks it against the endpoint; sending a matching `ENTRADA` is harmless and
 * sending a `SALIDA` gets a clear 400 instead of a confusing unknown-key error.
 * When it is absent the endpoint already implies the direction.
 */
const EntradaSchema = MovimientoInventarioCreateSchema;

export async function POST(request: NextRequest) {
  try {
    requireAdmin(await getUser(request));

    const input = parseBody(EntradaSchema, await request.json(), "No se pudo registrar la entrada");
    const movimiento = await inventario.registrarEntrada(input);

    return created(movimiento, "Entrada de inventario registrada");
  } catch (error) {
    return handleApiError(error);
  }
}
