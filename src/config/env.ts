/**
 * Typed accessors over the environment variables the API already reads.
 *
 * This is a facade only: every accessor returns exactly what the existing call
 * site reads, with the same fallback order and trimming rules. No variable is
 * renamed, no value or credential is introduced, and no call site is rewired
 * here. Existing readers keep working until their own migration cut.
 */

/** Service-role key reader; the privileged client still owns its validation. */
export function serviceRoleKey(): string | undefined {
  return process.env.SUPABASE_SERVICE_ROLE_KEY;
}

/** Supabase project URL reader. */
export function supabaseUrl(): string | undefined {
  return process.env.NEXT_PUBLIC_SUPABASE_URL;
}

/** Bootstrap token reader for the one-time admin setup endpoint. */
export function adminBootstrapToken(): string | undefined {
  return process.env.ADMIN_BOOTSTRAP_TOKEN;
}

/** CORS origin, trimmed with the same wildcard default as the middleware. */
export function corsAllowedOrigin(): string {
  return process.env.CORS_ALLOWED_ORIGIN?.trim() || "*";
}

/** Frontend origin, using the same three-step `||` fallback as the controller. */
export function frontendUrl(): string | undefined {
  return (
    process.env.FRONTEND_URL ||
    process.env.NEXT_PUBLIC_FRONTEND_URL ||
    process.env.PUBLIC_FRONTEND_URL
  );
}

/** Configured UTC offset in minutes; parsing stays in the schedule service. */
export function utcOffsetMinutos(): string | undefined {
  return process.env.TALLER_UTC_OFFSET_MINUTOS;
}
