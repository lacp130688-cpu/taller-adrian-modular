/**
 * Supabase client bound to the *admin* API surface (service role key).
 *
 * ####################################################################
 * # SERVICE ROLE KEY - SERVER ONLY. NEVER RETURN IT IN A RESPONSE.   #
 * # NEVER IMPORT IT FROM A CLIENT COMPONENT. NEVER COMMIT IT.        #
 * ####################################################################
 *
 * The service role key BYPASSES Row Level Security. Any code holding it can
 * read and write every row of every table, so treat every module that imports
 * this file as privileged server code.
 *
 * Use it for:
 *   - `supabase.auth.getUser(token)` validation, so token verification does not
 *     depend on the caller's own RLS policies (see `lib/auth/get-user.ts`).
 *   - administrative operations that must run regardless of RLS.
 *
 * Do NOT use it for ordinary CRUD. When RLS is correctly configured, the anon
 * client is the correct tool and it keeps the blast radius of a bug small.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "./types";

/** Alias for the fully typed client. */
export type TypedSupabaseAdminClient = SupabaseClient<Database>;

/**
 * Reads the required service role key.
 *
 * Throws with an actionable message when it is missing. This error targets the
 * operator, not an end user, and it is always reduced to a generic 500 by
 * `handleApiError`, so the key itself is never disclosed.
 */
function requireServiceRoleKey(): string {
  const value = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(
      "Missing environment variable SUPABASE_SERVICE_ROLE_KEY. Copy .env.example to " +
        ".env, fill in the service_role key from the Supabase dashboard " +
        "(Dashboard > Project Settings > API) and restart the dev server. This key " +
        "must never be exposed to the browser."
    );
  }

  return value.trim();
}

/**
 * Creates a new admin client. Call this only if you need an isolated instance;
 * prefer {@link getSupabaseAdmin} which reuses a memoized client.
 */
export function createAdminClient(): TypedSupabaseAdminClient {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (typeof supabaseUrl !== "string" || supabaseUrl.trim().length === 0) {
    throw new Error(
      "Missing environment variable NEXT_PUBLIC_SUPABASE_URL. Copy .env.example to " +
        ".env, fill in the Supabase project credentials and restart the dev server."
    );
  }

  return createClient<Database>(supabaseUrl.trim(), requireServiceRoleKey(), {
    auth: {
      // Stateless API: nothing to persist, refresh or sniff.
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

let cachedAdminClient: TypedSupabaseAdminClient | undefined;

/**
 * Returns the shared admin client, creating it on first use.
 *
 * Privileged singleton: only one instance of this client should ever exist per
 * process, which also keeps the service role key confined to this closure.
 */
export function getSupabaseAdmin(): TypedSupabaseAdminClient {
  if (cachedAdminClient === undefined) {
    cachedAdminClient = createAdminClient();
  }

  return cachedAdminClient;
}