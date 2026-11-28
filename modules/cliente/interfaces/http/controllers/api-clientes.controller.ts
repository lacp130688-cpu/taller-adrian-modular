/**
 * `GET /api/clientes` and `POST /api/clientes`.
 *
 * Customers are the workshop's billing identity, so every route in this subtree
 * is ADMIN only: a CLIENTE account may read its own stock, never the customer
 * list.
 *
 * The service is a module-level singleton. That is safe here because a service
 * holds no state: its constructor only allocates repositories, and none of them
 * touches the environment until a query actually runs (they call
 * `getSupabaseAnon()` inside their methods). So there is nothing to share and
 * nothing to leak between requests.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { ClienteService } from "@/cliente/application/use-cases/cliente.service";
import { SupabaseClienteRepository } from "@/cliente/infrastructure/repositories/supabase-cliente.repository";
import { parsePagination } from "@/lib/utils/pagination";
import { created, ok } from "@/lib/utils/response";
import { ClienteCreateSchema } from "@/lib/validations";

import { parseBody, parseBusquedaQuery, toPaginatedData } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const clientes = new ClienteService(new SupabaseClienteRepository());

/**
 * Body of `POST /api/clientes`: the customer plus the administrator's decision
 * about a possible duplicate.
 *
 * `forzar` is extracted before validating the customer payload because
 * `ClienteCreateSchema` is strict + effects-wrapped (superRefine/transform),
 * so `.extend()` is not available.
 */
export async function GET(request: NextRequest) {
  try {
    requireAdmin(await getUser(request));

    const searchParams = new URL(request.url).searchParams;
    const paginacion = parsePagination(searchParams);
    const buscar = parseBusquedaQuery(searchParams);

    const pagina = await clientes.listar(paginacion, buscar);

    return ok(toPaginatedData(pagina, paginacion), "Clientes obtenidos");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    requireAdmin(await getUser(request));

    const raw = (await request.json()) as Record<string, unknown>;
    const forzar = raw.forzar === true;
    const datosRaw = { ...raw };
    delete datosRaw.forzar;

    // `forzar` is a decision about the REQUEST, not a field of the customer:
    // it is separated here so the service receives exactly the customer data
    // (the create schema is strict and would reject the extra key).
    const datos = parseBody(ClienteCreateSchema, datosRaw);
    const cliente = await clientes.crear(datos, { forzar });

    return created(cliente, "Cliente creado");
  } catch (error) {
    return handleApiError(error);
  }
}
