/**
 * Privileged, service-role Supabase surface for infrastructure adapters.
 *
 * Thin re-exports only: the service-role key, client construction and the
 * memoized singleton stay in Core/supabase/admin.ts. Server-side use only.
 */
export { createAdminClient, getSupabaseAdmin } from "@/lib/supabase/admin";
export type { TypedSupabaseAdminClient } from "@/lib/supabase/admin";
export type * from "@/lib/supabase/types";
