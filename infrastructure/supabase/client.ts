/**
 * Public, RLS-bound Supabase surface for infrastructure adapters.
 *
 * Thin re-exports only: client construction, memoization and credentials stay
 * in Core/supabase. Use the admin facade in ./server for privileged work.
 */
export { createServerClient, getSupabaseAnon } from "@/lib/supabase/server";
export type { TypedSupabaseClient } from "@/lib/supabase/server";
export type * from "@/lib/supabase/types";
