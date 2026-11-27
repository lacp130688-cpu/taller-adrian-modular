/**
 * `POST /api/auth/login` - exchanges credentials for a session.
 *
 * WHY THE ANON CLIENT
 * Password verification uses the anon Supabase client, reached through
 * `AutenticacionAnonPort` and its adapter, never through the admin client.
 * The service role key bypasses Row Level Security and grants
 * `authenticate()`, so using it here would accept any password and make the
 * endpoint an authentication bypass. Only the anon key is subject to the
 * project's grants, which is exactly what a credential check needs.
 *
 * WHY `user_role` IS HERE NOW
 * The original design deliberately omitted the role, sending clients to
 * `GET /api/auth/me` for it. The redesigned flow needs the role at login time
 * so the UI can branch immediately (client profile vs. workshop dashboard)
 * without a second round-trip. It is read from `app_metadata` - the same blob
 * `resolveRole` reads in `lib/auth/get-user.ts` - and normalised through the
 * same `USER_ROLES` list, so this endpoint cannot report a role the guards
 * would not honour. Unknown/absent roles fall back to "CLIENTE", which is the
 * only role this endpoint is ever used for anyway.
 */
import { NextRequest } from "next/server";
import { z } from "zod";

import type { AutenticacionAnonPort, RevocacionSesionesPort } from "@/auth/domain/ports/auth";
import { SupabaseAutenticacionAnonAdapter, SupabaseRevocacionSesionesAdapter } from "@/auth/infrastructure/repositories/supabase-auth.adapter";
import { ApiError } from "@/lib/errors/api-error";
import { handleApiError } from "@/lib/errors/error-handler";
import { ok } from "@/lib/utils/response";
import { USER_ROLES, type UserRole } from "@/types/api";

import { parseBody } from "@/app/api/_lib/route-helpers";

const autenticacionAnon: AutenticacionAnonPort = new SupabaseAutenticacionAnonAdapter();
const revocaciones: RevocacionSesionesPort = new SupabaseRevocacionSesionesAdapter();

/** Body of the login request. */
const LoginSchema = z
  .object({
    email: z
      .string({ required_error: "El correo electrónico es obligatorio" })
      .trim()
      .min(1, "El correo electrónico es obligatorio")
      .email("El correo electrónico no tiene un formato válido"),
    password: z
      .string({ required_error: "La contraseña es obligatoria" })
      .min(1, "La contraseña es obligatoria"),
  })
  .strict();

/**
 * Reads the role reported by `app_metadata`, falling back to CLIENTE.
 *
 * Same normalisation as `resolveRole` (uppercase, closed set) but with a
 * default instead of `null`: the login contract promises a `user_role`, and a
 * client that receives `null` would have no branch to take. An account whose
 * metadata carries no recognised role can only be a client one - ADMIN is
 * always written by the server at creation time.
 */
function resolverRolLogin(appMetadata: Record<string, unknown> | undefined): UserRole {
  const crudo = appMetadata?.["role"];

  if (typeof crudo === "string") {
    const normalizado = crudo.trim().toUpperCase();

    if ((USER_ROLES as readonly string[]).includes(normalizado)) {
      return normalizado as UserRole;
    }
  }

  return "CLIENTE";
}

export async function POST(request: NextRequest) {
  try {
    const body = parseBody(LoginSchema, await request.json(), "Credenciales inválidas");

    const { data, error } = await autenticacionAnon.iniciarSesion(body.email, body.password);

    // "Unknown e-mail" and "wrong password" are reported identically on
    // purpose: a distinguishable answer turns this endpoint into an oracle for
    // enumerating the workshop's customer accounts.
    if (error !== null || data.session === null) {
      throw ApiError.unauthorized("Credenciales inválidas", [
        "Verifique el correo electrónico y la contraseña.",
      ]);
    }

    const { session } = data;

    // Enforce one active session per account: scope `others` keeps the session
    // just issued and revokes every prior one. A revoked JWT is then rejected
    // by `getUser` with 401 on the old device's next request, which closes it.
    // Fail closed: never hand out a session we cannot guarantee is unique.
    const { error: revokeError } = await revocaciones.revocar(
      session.access_token,
      "others"
    );

    if (revokeError !== null) {
      throw ApiError.internal(
        "No se pudo cerrar la sesión anterior. Intente iniciar sesión de nuevo."
      );
    }

    return ok(
      {
        user: {
          id: session.user.id,
          email: session.user.email,
        },
        user_role: resolverRolLogin(session.user.app_metadata),
        session: {
          access_token: session.access_token,
          refresh_token: session.refresh_token,
          token_type: session.token_type,
          expires_at: session.expires_at,
          expires_in: session.expires_in,
        },
      },
      "Sesión iniciada"
    );
  } catch (error) {
    return handleApiError(error);
  }
}
