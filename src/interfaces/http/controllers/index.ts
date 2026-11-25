/**
 * Thin HTTP facade over the canonical controller primitives.
 *
 * Re-exports the existing functions by identity; `route.ts` adapters are not
 * moved and keep importing their current modules byte for byte.
 */
export { handleApiError } from "@/lib/errors/error-handler";
export { created, noContent, ok } from "@/lib/utils/response";
