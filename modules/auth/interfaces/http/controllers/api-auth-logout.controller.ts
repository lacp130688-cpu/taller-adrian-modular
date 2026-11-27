/**
 * `POST /api/auth/logout` - revokes the presented session server side.
 *
 * WHY `auth.admin.signOut(token)` AND NOT `auth.signOut()`
 * The anon client has no session in memory: this API is stateless, the client is
 * created with `persistSession: false` and nothing ever calls `setSession`, so
 * `anon.auth.signOut()` would have no token to send and would silently do
 * nothing. The admin endpoint takes the JWT explicitly and revokes it for real.
 *
 * That is also the only reason this handler needs the service role key, and it
 * is why the token is re-extracted here: `getUser` validates the token but
 * intentionally returns only `{ userId, email, role }`, never the secret.
 *
 * AN ALREADY-REVOKED TOKEN IS A SUCCESS
 * A double logout, or a logout after the token expired, leaves the caller in the
 * state they asked for. Reporting an error there would be noise that trains
 * clients to retry. Any other failure is a genuine fault and is raised.
 */
import { NextRequest } from "next/server";

import type { AutenticacionPort, RevocacionSesionesPort } from "@/auth/domain/ports/auth";
import {
  SupabaseAutenticacionAdapter,
  SupabaseRevocacionSesionesAdapter,
} from "@/auth/infrastructure/repositories/supabase-auth.adapter";
import { ApiError } from "@/lib/errors/api-error";
import { handleApiError } from "@/lib/errors/error-handler";
import { ok } from "@/lib/utils/response";

const autenticacion: AutenticacionPort = new SupabaseAutenticacionAdapter();
const revocaciones: RevocacionSesionesPort = new SupabaseRevocacionSesionesAdapter();

/**
 * Reads the raw JWT out of the `Authorization` header.
 *
 * Duplicated from `lib/auth/get-user.ts` on purpose: that module keeps its parser
 * private so nothing else can reach for the token, and duplicating four lines is
 * cheaper than widening the auth module's public surface.
 */
function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");

  if (typeof header !== "string" || header.trim().length === 0) {
    return null;
  }

  const match = /^Bearer[ \t]+(\S+)$/i.exec(header.trim());

  return match === null ? null : match[1];
}

export async function POST(request: NextRequest) {
  try {
    // 401 when the header is missing, malformed, expired or rejected.
    await autenticacion.verificar(request);

    const token = extractBearerToken(request);

    if (token === null) {
      throw ApiError.unauthorized();
    }

    const { error } = await revocaciones.revocar(token);

    if (error !== null) {
      const status = error.status;
      const tokenInvalido =
        (typeof status === "number" && status >= 400 && status < 500) || error.code === "bad_jwt";

      if (!tokenInvalido) {
        throw ApiError.internal();
      }

      // The token is already unusable, which is the requested end state.
      console.warn("[auth/logout] Supabase rejected the token as invalid", error.code);
    }

    return ok({ revocado: true }, "Sesión cerrada");
  } catch (error) {
    return handleApiError(error);
  }
}
