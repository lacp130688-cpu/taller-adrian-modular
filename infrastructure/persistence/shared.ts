/**
 * Shared plumbing for every repository.
 *
 * Repositories are pure data access: they run PostgREST queries, normalise the
 * `{ data, error }` envelope and return plain rows. They never throw
 * `ApiError` (that is the service layer's job) and never encode a business
 * rule.
 *
 * Two contracts matter here because all six repositories would otherwise
 * duplicate them:
 *   - {@link RangoPaginado}: the optional PostgREST `.range(from, to)` window.
 *     `null` means "no pagination", produced by `parsePagination` when the
 *     client asks for `limit=0`.
 *   - {@link Paginado}: the `{ data, total }` envelope every list endpoint
 *     returns, re-exported from the domain kernel for legacy callers.
 */
import type { PostgrestError } from "@supabase/supabase-js";

/**
 * Inclusive PostgREST window.
 *
 * Mirrors the `from`/`to` fields of `PaginationParams` from
 * `lib/utils/pagination.ts`, narrowed to just what a query needs.
 */
export interface RangoPaginado {
  /** First row index, inclusive. `null` disables pagination. */
  from: number | null;
  /** Last row index, inclusive. `null` disables pagination. */
  to: number | null;
}

/** `{ data, total }` envelope returned by every `listar`. */
export type { Paginado } from "@/types/api";

/**
 * Unwraps a PostgREST result, rethrowing the driver error when present.
 *
 * The supabase-js query builder never throws on a database failure: it returns
 * `{ data, error }`. Forgetting to check `error` would silently turn a failed
 * query into an empty list, so every repository funnels through here instead.
 *
 * The thrown value is the raw `PostgrestError`, on purpose: `handleApiError`
 * already maps `23505` to 409, `23503` to 409, `PGRST116` to 404 and `42501` to
 * 403, so the service layer does not need to re-translate driver errors.
 */
export function assertNoError<TData>(result: {
  data: TData;
  error: PostgrestError | null;
}): TData {
  if (result.error !== null) {
    throw result.error;
  }

  return result.data;
}

/**
 * Unwraps a list query, defaulting to an empty array.
 *
 * An empty result set is a legitimate answer, so `data === null` (which
 * supabase-js also uses for "no rows") becomes `[]` instead of an error.
 */
export function assertRows<TData>(result: {
  data: TData[] | null;
  error: PostgrestError | null;
}): TData[] {
  if (result.error !== null) {
    throw result.error;
  }

  return result.data ?? [];
}

/**
 * Unwraps a query that must produce exactly one row.
 *
 * A `null` row with no error means the driver and the server disagreed about the
 * result, which is a server-side fault and never a client mistake. Throwing a
 * plain `Error` keeps it in the "unexpected" branch of `handleApiError`, so it
 * is logged server side and answered with an opaque 500.
 */
export function assertSingle<TData>(result: {
  data: TData | null;
  error: PostgrestError | null;
}): TData {
  if (result.error !== null) {
    throw result.error;
  }

  if (result.data === null) {
    throw new Error("Expected exactly one row but the database returned none");
  }

  return result.data;
}

/**
 * Escapes the wildcards of a Postgres `LIKE` pattern.
 *
 * Needed by the case-insensitive email lookup: without escaping, a stored
 * address such as `juan%mail.com` would match every other row.
 */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

/**
 * Normalises an optional free-text search term, or returns `null` when there is
 * nothing to search for.
 *
 * Two things happen here, and both matter:
 *   1. `null`, `undefined` and blank strings become `null`. A search box the
 *      user cleared must behave exactly like one that was never used: an empty
 *      pattern would otherwise match every row through `%`.
 *   2. The term is trimmed and length-capped. The cap keeps a pathological
 *      input from producing a huge `LIKE` pattern; it is a sanity bound, not a
 *      security control.
 *
 * The result is NOT escaped. Callers escape it with {@link escapeLike} after
 * any further composition, so the escaping always happens as late as possible.
 */
export function normalizarTerminoBusqueda(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  const termino = value.trim();

  if (termino.length === 0) {
    return null;
  }

  return termino.slice(0, BUSQUEDA_MAX_CARACTERES);
}

/** Upper bound for a search term, so no caller can send an unbounded pattern. */
export const BUSQUEDA_MAX_CARACTERES = 80;
