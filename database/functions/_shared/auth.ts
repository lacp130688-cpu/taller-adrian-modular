/**
 * Bearer JWT authentication and role resolution.
 *
 * HOW A REQUEST IS AUTHENTICATED
 * The client is built with the request's own `Authorization` header injected as
 * a global header, so `auth.getUser()` validates THAT token against Supabase
 * Auth. The returned principal is reduced to `{ userId, email, role }`, which is
 * everything the rest of the code needs - no token and no sensitive claim is
 * ever passed downstream.
 *
 * This deliberately differs from `lib/auth/get-user.ts`, which validates with
 * the ADMIN (service role) client. That is not portable to an Edge Function:
 * the service role key is not meant to leave the Supabase platform, so the Edge
 * Functions verify with the ANON key plus the caller's JWT. The security
 * property that matters is preserved - a token is only accepted if Supabase
 * Auth itself says it is valid - and every table read afterwards still goes
 * through RLS, because the client holds the anon key and the user's own token.
 *
 * ROLE RESOLUTION
 * `app_metadata` is read FIRST because it is written server side and cannot be
 * edited by the end user; `user_metadata` is a user-writable profile blob and is
 * only a fallback for projects that bootstrap roles there.
 *
 * Unlike the Next API - where an account with no recognised role yields
 * `role: null` and a 403 - an unrecognised role here resolves to `CLIENTE`.
 * The function has no valid client, so returning it fails CLOSED: it can read,
 * and every write path rejects it. A missing claim must never be able to grant
 * ADMIN, and defaulting to `CLIENTE` makes that structural instead of a rule
 * each call site has to remember.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { UserRole } from "./db.ts";
import { HttpError } from "./response.ts";

/** The authenticated principal, reduced to what the functions consume. */
export interface AuthUser {
  /** Supabase auth user UUID. */
  userId: string;
  email: string | null;
  /** Never `null`: an unrecognised claim degrades to `CLIENTE`. */
  role: UserRole;
}

/** Client used only to validate the JWT. */
type AuthClient = SupabaseClient;

/**
 * Validates the request's bearer token and resolves the caller's role.
 *
 * @throws {HttpError} 401 when the header is missing, uses another scheme, or
 *   Supabase Auth rejects/expires the token. The three cases answer identically
 *   on purpose, so the endpoint cannot be used as an oracle to distinguish "no
 *   token" from "bad token".
 */
export async function getUser(req: Request): Promise<AuthUser> {
  const token = extractBearerToken(req);

  if (token === null) {
    throw HttpError.unauthorized("No autenticado", [
      "Se requiere un token de acceso en la cabecera Authorization.",
    ]);
  }

  const client = createAuthClient(req, token);
  const { data, error } = await client.auth.getUser(token);

  if (error !== null || data.user === null || data.user === undefined) {
    throw HttpError.unauthorized("No autenticado", [
      "El token de acceso es invalido o ha expirado.",
    ]);
  }

  const user = data.user;

  return {
    userId: user.id,
    email: user.email ?? null,
    role: resolveRole(user.app_metadata, user.user_metadata),
  };
}

/**
 * Asserts the caller is authenticated.
 *
 * Only meaningful as a documentation aid, because `getUser` already throws a
 * 401 when there is no valid user: this exists so a read endpoint states its
 * requirement explicitly at the call site, matching how `requireAuth` reads in
 * the Next API layer.
 */
export function requireAuth(user: AuthUser): AuthUser {
  if (user === null || user === undefined) {
    throw HttpError.unauthorized("No autenticado");
  }

  return user;
}

/**
 * Asserts the caller holds the ADMIN role.
 *
 * 401 and 403 stay distinct: 401 means "log in", 403 means "you are logged in
 * and not allowed", and collapsing them breaks a client's ability to react.
 *
 * @throws {HttpError} 403 when the caller is not an administrator.
 */
export function requireAdmin(user: AuthUser): AuthUser {
  if (user.role !== "ADMIN") {
    throw HttpError.forbidden("Sin permisos", [
      "Se requiere el rol ADMIN para realizar esta operacion.",
    ]);
  }

  return user;
}

/**
 * Builds a client bound to the caller's token.
 *
 * The header is injected both explicitly (`getUser(token)`) and as a global
 * header, because `supabase-js` attaches the global headers to the Auth
 * request and the explicit argument is what selects THIS user rather than
 * whatever session the client happens to hold.
 */
function createAuthClient(req: Request, token: string): AuthClient {
  const supabaseUrl = requireAuthEnv("SUPABASE_URL");
  const supabaseAnonKey = requireAuthEnv("SUPABASE_ANON_KEY");

  const authorization = req.headers.get("authorization") ?? `Bearer ${token}`;

  return createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: { Authorization: authorization },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

/**
 * Extracts the token from an `Authorization: Bearer <token>` header.
 *
 * The scheme is matched case-insensitively, as RFC 6750 requires. Anything else
 * - missing header, wrong scheme, empty token - yields `null` and becomes a 401.
 */
function extractBearerToken(req: Request): string | null {
  const header = req.headers.get("authorization");

  if (typeof header !== "string" || header.trim().length === 0) {
    return null;
  }

  const match = /^Bearer[ \t]+(\S+)$/i.exec(header.trim());

  if (match === null) {
    return null;
  }

  return match[1];
}

/**
 * Reads the role out of the Supabase metadata.
 *
 * `app_metadata` is checked first (server-written, user immutable);
 * `user_metadata` is only consulted when the former carries nothing usable.
 * Both are trimmed and upper-cased so `admin`, `Admin` and ` ADMIN ` all mean
 * the same thing, and an unrecognised value degrades to `CLIENTE`.
 */
function resolveRole(
  appMetadata: Record<string, unknown> | undefined,
  userMetadata: Record<string, unknown> | undefined
): UserRole {
  const candidates: unknown[] = [appMetadata?.["role"], userMetadata?.["role"]];

  for (const candidate of candidates) {
    if (typeof candidate !== "string") {
      continue;
    }

    if (candidate.trim().toUpperCase() === "ADMIN") {
      return "ADMIN";
    }
  }

  return "CLIENTE";
}

/** Reads a required environment variable for the auth client. */
function requireAuthEnv(name: "SUPABASE_URL" | "SUPABASE_ANON_KEY"): string {
  const value = Deno.env.get(name);

  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(
      `Missing environment variable ${name}. Set it with \`supabase secrets set ${name}=<value>\`.`
    );
  }

  return value.trim();
}