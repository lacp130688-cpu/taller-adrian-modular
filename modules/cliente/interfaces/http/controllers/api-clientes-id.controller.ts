/**
 * `GET|PATCH|DELETE /api/clientes/[id]`.
 *
 * `params.id` is a string in the App Router, so it goes through `parseIdParam`
 * before it ever reaches a service. Without that step `Number("1abc")` would be
 * `NaN` and the query would fail as a 500 on a malformed primary key, which is
 * the wrong status for a client typo.
 *
 * PATCH is validated with `ClienteUpdateSchema`, whose `.strict()` shape rejects
 * an `id` or `created_at` sent by mistake. The validated payload - not the raw
 * body - is what the service receives.
 *
 * DELETE answers `204 No Content`, so the resource name and the id are folded
 * into the error detail the service raises when the row is missing or still
 * referenced by a vehicle.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { ClienteService } from "@/cliente/application/use-cases/cliente.service";
import { SupabaseClienteRepository } from "@/cliente/infrastructure/repositories/supabase-cliente.repository";
import { noContent, ok } from "@/lib/utils/response";
import { ClienteUpdateSchema } from "@/lib/validations";

import { parseBody, parseIdParam } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const clientes = new ClienteService(new SupabaseClienteRepository());

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del cliente");
    const cliente = await clientes.obtener(id);

    return ok(cliente, "Cliente obtenido");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del cliente");
    const input = parseBody(ClienteUpdateSchema, await request.json());
    const cliente = await clientes.actualizar(id, input);

    return ok(cliente, "Cliente actualizado");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del cliente");
    await clientes.eliminar(id);

    return noContent();
  } catch (error) {
    return handleApiError(error);
  }
}
