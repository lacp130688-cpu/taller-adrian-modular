/**
 * `GET|PATCH|DELETE /api/repuestos/[id]`.
 *
 * Updating `precio_venta` here does not touch historical consumptions: they
 * carry their own frozen `precio_unitario`. The service owns that guarantee and
 * this route adds no special handling for it.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { RepuestoService } from "@/inventario/application/use-cases/repuesto.service";
import { SupabaseRepuestoRepository } from "@/inventario/infrastructure/repositories/supabase-repuesto-inventario.adapter";
import { noContent, ok } from "@/lib/utils/response";
import { RepuestoInsumoUpdateSchema } from "@/lib/validations";

import { parseBody, parseIdParam } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const repuestos = new RepuestoService(new SupabaseRepuestoRepository());

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del repuesto");
    const repuesto = await repuestos.obtener(id);

    return ok(repuesto, "Repuesto obtenido");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del repuesto");
    const input = parseBody(RepuestoInsumoUpdateSchema, await request.json());
    const repuesto = await repuestos.actualizar(id, input);

    return ok(repuesto, "Repuesto actualizado");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del repuesto");
    await repuestos.eliminar(id);

    return noContent();
  } catch (error) {
    return handleApiError(error);
  }
}
