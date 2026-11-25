/**
 * Thin HTTP facade over the canonical authentication guards.
 *
 * Re-exports the existing functions by identity; `src/middleware.ts` and the
 * controllers are not rewired in this cut.
 */
export { getUser } from "@/lib/auth/get-user";
export { getClienteAutenticado, requireClienteActual, requireClienteId } from "@/lib/auth/own";
export { isAdmin, requireAdmin, requireRole } from "@/lib/auth/permissions";
