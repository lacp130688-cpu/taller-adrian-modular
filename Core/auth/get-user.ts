/**
 * Bearer token authentication for route handlers.
 *
 * The flow is deliberately boring and explicit:
 *   1. Read `Authorization: Bearer <token>` from the request.
 *   2. Ask Supabase to verify that token with the ADMIN client.
 *   3. Map the verified user to a minimal {@link AuthUser}.
 *
 * Why the admin client and not the anon one: `auth.getUser()` calls the Supabase
 * Auth server with whatever key the client holds. With the anon key that call
 * is itself subject to grants/RLS, so token validation would silently start
 * failing (or start passing) depending on the caller's own policies. The
 * service role key validates tokens independently of any table policy, which is
 * what makes the answer trustworthy.
 *
 * Only this module may read the service role key for auth purposes, and the
 * verified user is reduced to `{ userId, email, role }` so nothing sensitive
 * leaks downstream.
 */
import { ApiError } from "@/lib/errors/api-error";
import { getSupabaseAdmin, type TypedSupabaseAdminClient } from "@/lib/supabase/admin";
import { USER_ROLES, type UserRole } from "@/types/api";

/** The authenticated principal, as consumed by the rest of the API. */
export interface AuthUser {
  /** Supabase auth user UUID. */
  userId: string;
  email: string | null;
  /** `null` when the account exists but carries no recognised role. */
  role: UserRole | null;
}

/**
 * Extracts the token from an `Authorization: Bearer <token>` header.
 *
 * The scheme is matched case-insensitively, as required by RFC 6750. Anything
 * else - missing header, wrong scheme, empty token - yields `null`, and the
 * caller turns that into a 401.
 */
function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");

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
 * Reads the role from the Supabase metadata.
 *
 * `app_metadata` is checked FIRST and on purpose: it is written server side and
 * cannot be edited by the end user, whereas `user_metadata` is a user-writable
 * profile blob. Falling back to `user_metadata` is supported because plenty of
 * projects bootstrap roles there, but it must never take precedence.
 */
function resolveRole(
  appMetadata: Record<string, unknown> | undefined,
  userMetadata: Record<string, unknown> | undefined
): UserRole | null {
  const candidates: unknown[] = [appMetadata?.["role"], userMetadata?.["role"]];

  for (const candidate of candidates) {
    if (typeof candidate !== "string") {
      continue;
    }

    const normalised = candidate.trim().toUpperCase();

    if ((USER_ROLES as readonly string[]).includes(normalised)) {
      return normalised as UserRole;
    }
  }

  return null;
}

/**
 * Authenticates a request and resolves the caller's role.
 *
 * @param request     The incoming request; only its `Authorization` header is read.
 * @param adminClient Optional admin client. Defaults to the shared singleton.
 *                    Useful for tests and for batch jobs that already hold one.
 *
 * @throws {ApiError} 401 when the header is missing, malformed, or the token is
 *                    rejected/expired by Supabase. The two cases are reported
 *                    identically on purpose so the endpoint cannot be used as an
 *                    oracle to tell "no token" from "bad token".
 */
export async function getUser(
  request: Request,
  adminClient?: TypedSupabaseAdminClient
): Promise<AuthUser> {
  const token = extractBearerToken(request);

  if (token === null) {
    throw ApiError.unauthorized();
  }

  const client = adminClient ?? getSupabaseAdmin();
  const { data, error } = await client.auth.getUser(token);

  if (error !== null || data.user === null || data.user === undefined) {
    throw ApiError.unauthorized();
  }

  const user = data.user;

  return {
    userId: user.id,
    email: user.email ?? null,
    role: resolveRole(user.app_metadata, user.user_metadata),
  };
}