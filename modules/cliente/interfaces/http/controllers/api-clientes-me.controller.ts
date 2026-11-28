/**
 * `GET|PATCH /api/clientes/me` - the caller's own customer profile.
 *
 * WHY THIS EXISTS
 * A CLIENTE must never address `/api/clientes/[id]`: that route is admin-only
 * and takes an id from the path, which means the client would be responsible
 * for picking the right row. Here the row is derived from the JWT
 * (`cliente.auth_uid` via `lib/auth/own.ts`), so there is no id to guess and
 * no id to tamper with - ownership is structural, not a permission check the
 * caller could forget to pass.
 *
 * TWO DIFFERENT "NO PROFILE" ANSWERS
 *   - Not a CLIENTE (or no token)      -> 401 "Debe iniciar sesión como cliente"
 *     from `requireClienteActual`.
 *   - CLIENTE but no linked `cliente`  -> 404 "Perfil de cliente no encontrado".
 *     Happens on accounts created before public registration existed; the fix
 *     is to register again, which is what the error detail says.
 *   The 401 is answered FIRST on GET, while PATCH answers 404 for the missing
 *   row right after the role check: the PATCH caller is already known to be a
 *   client, and "your profile does not exist" is the only actionable truth.
 *
 * PATCH is validated with `ClienteUpdateSchema`: `.strict()` rejects `id`,
 * `auth_uid`, `created_at` and any other unknown key, and the service passes
 * only the four whitelisted columns to the repository - so a client can never
 * re-point `auth_uid` at somebody else's row, not even by editing the request.
 */
import { NextRequest } from "next/server";

import { getClienteAutenticado, requireClienteActual } from "@/lib/auth/own";
import { ApiError } from "@/lib/errors/api-error";
import { handleApiError } from "@/lib/errors/error-handler";
import { ClienteService } from "@/cliente/application/use-cases/cliente.service";
import { SupabaseClienteRepository } from "@/cliente/infrastructure/repositories/supabase-cliente.repository";
import { ok } from "@/lib/utils/response";
import { ClienteUpdateSchema } from "@/lib/validations";

import { parseBody } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const clientes = new ClienteService(new SupabaseClienteRepository());

export async function GET(request: NextRequest) {
  try {
    const actual = await requireClienteActual(request);

    if (actual.idCliente === null) {
      // Unreachable: `requireClienteActual` already rejected a missing row.
      // Kept so the narrowing is explicit instead of an `as number` cast.
      throw ApiError.notFound("Perfil de cliente no encontrado", [
        "Esta cuenta no tiene perfil de cliente; regístrese de nuevo para crearlo.",
      ]);
    }

    const perfil = await clientes.obtener(actual.idCliente);

    return ok(perfil, "Perfil de cliente obtenido");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const actual = await getClienteAutenticado(request);

    if (actual.role !== "CLIENTE") {
      throw ApiError.unauthorized("Debe iniciar sesión como cliente");
    }

    if (actual.idCliente === null) {
      // Old account with no `cliente` row: there is nothing to patch. The
      // detail tells the user the one thing that fixes it.
      throw ApiError.notFound("Perfil de cliente no encontrado", [
        "Esta cuenta no tiene perfil de cliente; regístrese de nuevo para crearlo.",
      ]);
    }

    const input = parseBody(ClienteUpdateSchema, await request.json());

    // The service re-validates, enforces e-mail uniqueness and passes only
    // { nombre, telefono, email, direccion } down to the repository.
    const perfil = await clientes.actualizar(actual.idCliente, input);

    return ok(perfil, "Perfil actualizado");
  } catch (error) {
    return handleApiError(error);
  }
}
