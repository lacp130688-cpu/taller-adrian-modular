/**
 * `GET /api/auth/me` - who am I?
 *
 * Returns the principal exactly as `resolveRole` decided it, plus the linked
 * customer profile when a `cliente` row is linked through `auth_uid`. Two
 * layers of truth on purpose:
 *
 *   - `{ userId, email, role }` comes from the verified JWT, so this endpoint
 *     can never report a role the guards in `lib/auth/permissions.ts` would
 *     not honour.
 *   - `{ id_cliente, nombre, telefono }` comes from the `cliente` row linked
 *     through `auth_uid`. It is present only when the row exists; an account
 *     without one (old account, never completed the public registration)
 *     simply omits those fields instead of failing, because "am I logged in?"
 *     and "do I have a profile?" are different questions.
 *
 * WHY THE PROFILE IS RESOLVED FOR EVERY ROLE (not just CLIENTE)
 * The navbar shows "<nombre> / <rol>", so ADMIN needs its display name too.
 * The bootstrap provisions the owner through `crearCuentaConCliente`, which
 * writes a `cliente` row for the ADMIN as well, so the linked row is the one
 * source of a human-readable name for both roles. This is presentation only:
 * `getClienteAutenticado` still refuses to expose an `idCliente` for ADMIN, so
 * ownership semantics in `lib/auth/own.ts` are unchanged - the row is read
 * here, by `auth_uid`, purely to answer "who am I?".
 *
 * The profile lookup goes through `obtenerPorAuthUid` rather than
 * `getClienteAutenticado` for exactly that reason: the latter deliberately
 * returns `idCliente: null` for ADMIN, which would hide the owner's name.
 *
 * `dynamic = "force-dynamic"` is explicit rather than inferred: the handler
 * already reads `request.headers`, which makes it dynamic, but stating it keeps
 * the build from ever attempting to prerender an endpoint whose entire answer
 * depends on a request header.
 */
import { NextRequest } from "next/server";

import { getClienteAutenticado } from "@/lib/auth/own";
import { handleApiError } from "@/lib/errors/error-handler";
import { ClienteRepository } from "@/cliente/infrastructure/persistence/cliente.repository";
import { ok } from "@/lib/utils/response";
import { nombreCompletoPersona } from "@/lib/validations/reglas";

export const dynamic = "force-dynamic";

const clientes = new ClienteRepository();

export async function GET(request: NextRequest) {
  try {
    const actual = await getClienteAutenticado(request);

    const base = { userId: actual.userId, email: actual.email, role: actual.role };

    // Resolve the linked `cliente` row by `auth_uid` for ANY role so the navbar
    // can render "<nombre> / <rol>" for clients and the owner alike. See the
    // header note: ownership stays role-scoped in `lib/auth/own.ts`.
    const fila = await clientes.obtenerPorAuthUid(actual.userId);

    if (fila === null) {
      // The row vanished between the ownership lookup and this read (the
      // account was unlinked in between). Report the bare principal rather
      // than a 500: the caller IS authenticated, they just have no profile.
      return ok(base, "Usuario autenticado");
    }

    return ok(
      {
        ...base,
        id_cliente: fila.id,
        nombre: nombreCompletoPersona(fila.nombres ?? "", fila.apellidos ?? ""),
        nombres: fila.nombres ?? null,
        apellidos: fila.apellidos ?? null,
        telefono: fila.telefono,
      },
      "Usuario autenticado"
    );
  } catch (error) {
    return handleApiError(error);
  }
}
