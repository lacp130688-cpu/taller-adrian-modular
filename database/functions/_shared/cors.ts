/**
 * CORS headers for every Edge Function in this project.
 *
 * WHY A SHARED MODULE
 * Supabase Edge Functions do NOT get CORS headers for free: the runtime answers
 * the request without any, so a browser preflight fails and the function is
 * unreachable from the frontend. Every function therefore has to add them
 * itself, and copying the literal header block into five `index.ts` files is
 * how a fix to one function gets silently lost in the other four.
 *
 * ORIGIN RESOLUTION
 * The allowed origin comes from the `ALLOWED_ORIGIN` environment variable and
 * falls back to `*`. The fallback is deliberate: an unset variable in local
 * development must not silently break the frontend, and `*` is safe here because
 * the functions authenticate with a bearer JWT rather than a cookie. A cookie
 * based API would NOT be safe with `*` (it is what makes CSRF possible), so the
 * fallback exists only for this stateless, token-authenticated surface.
 */

/**
 * Builds the CORS header block.
 *
 * Read fresh on every call rather than cached at module load: the value comes
 * from the environment, and reading it lazily keeps a single Edge Function
 * bundle correct whether it runs locally (`.env` in `supabase/functions/`) or
 * deployed (secret set through `supabase secrets set`).
 */
export function corsHeaders(): Record<string, string> {
  const allowedOrigin = readAllowedOrigin();

  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Max-Age": "86400",
  };
}

/**
 * The origin the frontend is served from.
 *
 * A blank or unset variable collapses to `*` rather than to an empty header:
 * an `Access-Control-Allow-Origin: ""` value makes the browser reject every
 * response, which looks like an outage instead of a misconfiguration.
 */
function readAllowedOrigin(): string {
  const configured = Deno.env.get("ALLOWED_ORIGIN");

  if (typeof configured !== "string") {
    return "*";
  }

  const trimmed = configured.trim();

  return trimmed.length > 0 ? trimmed : "*";
}

/**
 * Answers a CORS preflight (`OPTIONS`).
 *
 * Returns `204 No Content` on purpose: a preflight carries no body, so there is
 * nothing to serialise, and `204` is the status the spec expects for a
 * successful preflight. The full CORS block is included because a preflight
 * response that omits it fails the check just as a normal response would.
 */
export function handleOptions(req: Request): Response {
  return new Response(null, { status: 204, headers: corsHeaders() });
}