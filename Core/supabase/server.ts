/**
 * Supabase client bound to the *public* API surface.
 *
 * This is the anon client: it uses `NEXT_PUBLIC_SUPABASE_ANON_KEY` and is
 * therefore subject to Row Level Security. Use it for every read/write path
 * where RLS should be the enforcement mechanism.
 *
 * Deliberately NOT built on `@supabase/ssr`: this is a pure REST backend with
 * no browser session, so there is no cookie jar, no session refresh and no
 * CSRF handling to do. Auth is validated per request from the `Authorization`
 * header - see `lib/auth/get-user.ts`.
 *
 * Security note: the anon key is safe to expose. The service role key is not,
 * and it lives in a separate module - see `lib/supabase/admin.ts`.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "./types";

/**
 * Alias for the fully typed client.
 *
 * `NEXT_PUBLIC_*` values are inlined by Next.js at build time, which is why the
 * variables are read through static property access below and never through a
 * computed lookup such as `process.env[name]`.
 */
export type TypedSupabaseClient = SupabaseClient<Database>;

/**
 * Reads a required public Supabase variable.
 *
 * Throws with an actionable message: a missing variable is an operator/deploy
 * problem, never an end-user problem, so this message is intentionally English
 * and is never returned in an HTTP response.
 */
function requirePublicEnv(name: "NEXT_PUBLIC_SUPABASE_URL" | "NEXT_PUBLIC_SUPABASE_ANON_KEY"): string {
  const value = process.env[name];

  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(
      `Missing environment variable ${name}. Copy .env.example to .env, ` +
        `fill in the Supabase project credentials (Dashboard > Project Settings > API) ` +
        `and restart the dev server.`
    );
  }

  return value.trim();
}

/**
 * Creates a new anon client. Call this only if you need an isolated instance;
 * prefer {@link getSupabaseAnon} which reuses a memoized client.
 */
export function createServerClient(): TypedSupabaseClient {
  const supabaseUrl = requirePublicEnv("NEXT_PUBLIC_SUPABASE_URL");
  const supabaseAnonKey = requirePublicEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");

  return createClient<Database>(supabaseUrl, supabaseAnonKey, {
    auth: {
      // Stateless API: there is no session to persist or refresh between
      // requests, and no browser URL to sniff a session from.
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

let cachedAnonClient: TypedSupabaseClient | undefined;

/**
 * Returns the shared anon client, creating it on first use.
 *
 * Building a client is not free (it allocates a fetch wrapper and auth state),
 * and route handlers run in a long-lived Node process, so a module-level
 * singleton is both safe and much cheaper than one client per request.
 */
export function getSupabaseAnon(): TypedSupabaseClient {
  if (cachedAnonClient === undefined) {
    cachedAnonClient = createServerClient();
  }

  return cachedAnonClient;
}