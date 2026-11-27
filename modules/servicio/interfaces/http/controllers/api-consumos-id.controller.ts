/**
 * `PATCH|DELETE /api/consumos/[id]`.
 *
 * WHY CONSUMPTIONS HAVE THEIR OWN TOP LEVEL ROUTE
 * A consumption is addressed by its own id, not by "service order plus line", so
 * nesting it under `/servicios/[id]/consumos` would force the caller to know
 * which order a line belongs to just to edit it. Listing and creating stay nested
 * under the order, because those are always performed in its context.
 *
 * NO POST HERE
 * Creation lives at `POST /api/servicios/[id]/consumos`, which is the only place
 * that can coordinate the consumption line with its stock movement.
 *
 * STOCK IS ADJUSTED BY THESE ROUTES
 * Both routes keep the append-only ledger in sync with the consumption lines
 * (decision recorded in `servicio.service.ts`): DELETE appends a compensating
 * ENTRADA that returns the part's stock, and PATCH re-syncs the ledger when the
 * part or the quantity changes (SALIDA for an increase, ENTRADA for a decrease,
 * ENTRADA+SALIDA for a part swap). Each compensating movement carries a `motivo`
 * so the audit trail states exactly why it exists.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { ServicioService } from "@/application/use-cases";
import { SupabaseServicioRepository } from "@/servicio/infrastructure/repositories/supabase-servicio.adapter";
import { SupabaseCitaRepository, SupabaseVehiculosParaCita } from "@/cita/infrastructure/repositories/supabase-cita.adapter";
import { SupabaseRepuestoRepository, SupabaseInventarioRepository } from "@/inventario/infrastructure/repositories/supabase-repuesto-inventario.adapter";
import { noContent, ok } from "@/lib/utils/response";

import { ConsumoActualizacionSchema } from "@/app/api/_lib/consumo-validation";
import { parseBody, parseIdParam } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const servicios = new ServicioService(
  new SupabaseServicioRepository(),
  new SupabaseVehiculosParaCita(),
  new SupabaseRepuestoRepository(),
  new SupabaseInventarioRepository(),
  new SupabaseCitaRepository()
);

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del consumo");
    const input = parseBody(ConsumoActualizacionSchema, await request.json());

    const consumo = await servicios.actualizarConsumo(id, input);

    return ok(consumo, "Consumo actualizado");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del consumo");
    await servicios.eliminarConsumo(id);

    return noContent();
  } catch (error) {
    return handleApiError(error);
  }
}
