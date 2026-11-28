/**
 * `GET /api/clientes/[id]/historial`.
 *
 * One call, not three: the service returns the customer with their vehicles and
 * the appointments and service orders of each vehicle. It is a separate route
 * rather than a query flag on `GET /api/clientes/[id]` because it is a
 * different cost profile - several joins - and a client that only needs a phone
 * number should not pay for it.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { ClienteService } from "@/cliente/application/use-cases/cliente.service";
import { SupabaseClienteRepository } from "@/cliente/infrastructure/repositories/supabase-cliente.repository";
import { ok } from "@/lib/utils/response";

import { parseIdParam } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const clientes = new ClienteService(new SupabaseClienteRepository());

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del cliente");
    const historial = await clientes.historial(id);

    return ok(historial, "Historial del cliente obtenido");
  } catch (error) {
    return handleApiError(error);
  }
}
