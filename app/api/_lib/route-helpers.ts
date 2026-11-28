/**
 * Plumbing shared by every route handler.
 *
 * WHY THIS FILE EXISTS
 * Every handler repeats the same four mechanical steps: turn a path segment
 * into a number, turn a JSON body into a validated payload, turn a query
 * parameter into an optional enum, and wrap a `{ data, total }` envelope with
 * its pagination metadata. Copy-pasting those four steps into 28 route files
 * guarantees they drift apart, so they live here instead.
 *
 * WHERE IT LIVES
 * `app/api/_lib/` is a private folder: the App Router ignores any `_`-prefixed
 * directory when it builds the route table, so nothing here is routable. Keeping
 * the helpers next to the handlers they serve means the route layer owns its own
 * plumbing and the verified `lib/` foundation tree stays untouched.
 *
 * RULES THIS MODULE ENFORCES
 * - Zod never throws out of a handler: `safeParse` + `ApiError.badRequest`.
 * - Error details are Spanish and name the offending field.
 * - No repository is touched here, only reshaped input and output.
 */
import { z } from "zod";

import { ApiError, DEFAULT_ERROR_MESSAGES } from "@/lib/errors/api-error";
import type { Paginado } from "@/infrastructure/persistence/shared";
import type { PaginationParams } from "@/lib/utils/pagination";

/** Pagination metadata returned next to every list payload. */
export interface PageMeta {
  /** Total number of rows matching the filter, ignoring pagination. */
  total: number;
  /** Page size actually applied, after clamping to the configured maximum. */
  limit: number;
  /** Zero-based index of the first returned row. */
  offset: number;
}

/** `{ data, meta }` envelope used by every list endpoint. */
export interface PaginatedData<TData> {
  data: TData[];
  meta: PageMeta;
}

/**
 * Adds the pagination metadata the repository does not carry.
 *
 * `Paginado` only knows `total`; the effective `limit`/`offset` are known to
 * `parsePagination`, so the client is told what was actually applied - which is
 * not necessarily what it asked for, because both values are clamped.
 */
export function toPaginatedData<TData>(
  paginado: Paginado<TData>,
  paginacion: PaginationParams
): PaginatedData<TData> {
  return {
    data: paginado.data,
    meta: {
      total: paginado.total,
      limit: paginacion.limit,
      offset: paginacion.offset,
    },
  };
}

/**
 * Renders Zod issues as end-user facing detail lines, in Spanish.
 *
 * Mirrors the mapping in `lib/errors/error-handler.ts`: an unknown key would
 * otherwise surface Zod's English default text, and every schema is `.strict()`
 * so an `id` or `created_at` sent by mistake is the most common failure.
 */
function formatZodIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    if (issue.code === "unrecognized_keys") {
      const plural = issue.keys.length > 1;

      return `Campo${plural ? "s" : ""} no permitido${plural ? "s" : ""}: ${issue.keys.join(", ")}`;
    }

    const path = issue.path.join(".");

    return path.length > 0 ? `${path}: ${issue.message}` : issue.message;
  });
}

/**
 * Validates a payload without throwing a `ZodError`.
 *
 * Handlers validate before calling a service so the request is rejected at the
 * boundary, with the field-level explanation attached. The services parse again
 * on purpose: that is the layer that owns the business contract, and an internal
 * caller must not be able to skip validation by going straight to a service.
 *
 * @throws {ApiError} 400 when the payload does not satisfy the schema.
 */
export function parseBody<TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  body: unknown,
  message: string = DEFAULT_ERROR_MESSAGES.badRequest
): z.infer<TSchema> {
  const resultado = schema.safeParse(body);

  if (!resultado.success) {
    throw ApiError.badRequest(message, formatZodIssues(resultado.error));
  }

  return resultado.data;
}

/**
 * Turns a path segment into a positive integer id.
 *
 * `Number.parseInt("12abc")` returns `12`, and `Number.parseInt("")` returns
 * `NaN`, so a plain parseInt would silently accept junk and let it reach the
 * database as a malformed primary key. The digits-only regex rejects that up
 * front, and `Number.isSafeInteger` rejects magnitudes Postgres could not store.
 *
 * @throws {ApiError} 400 when the segment is not a positive integer.
 */
export function parseIdParam(value: string | undefined | null, campo: string = "id"): number {
  const raw = typeof value === "string" ? value.trim() : "";
  const rejection = `El ${campo} debe ser un número entero positivo`;

  if (!/^\d+$/.test(raw)) {
    throw ApiError.badRequest(rejection, [
      `Valor recibido: ${raw.length > 0 ? raw : "vacío"}.`,
    ]);
  }

  const parsed = Number.parseInt(raw, 10);

  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw ApiError.badRequest(rejection, [`Valor recibido: ${raw}.`]);
  }

  return parsed;
}

/**
 * Reads an optional positive integer from the query string.
 *
 * An absent or blank value means "not filtered", matching the lenient philosophy
 * of `parsePagination`: `?id_cliente=` is a client that forgot to fill the
 * filter in, not a request for the customer with no id.
 *
 * @throws {ApiError} 400 when the value is present but unusable.
 */
export function parseOptionalIdQuery(
  searchParams: URLSearchParams,
  clave: string,
  campo: string = clave
): number | undefined {
  const raw = searchParams.get(clave);

  if (raw === null || raw.trim().length === 0) {
    return undefined;
  }

  return parseIdParam(raw, campo);
}

/**
 * Reads an optional closed-set value from the query string.
 *
 * `?estado=PROGRAMADA` filters, `?estado=` does not. A value outside the closed
 * set is a 400 rather than a silently ignored filter: answering with the full
 * list when the caller asked for a subset is a bug that is very hard to spot.
 *
 * @throws {ApiError} 400 when the value is present but outside the closed set.
 */
export function parseEnumQuery<TSchema extends z.ZodTypeAny>(
  searchParams: URLSearchParams,
  clave: string,
  schema: TSchema
): z.infer<TSchema> | undefined {
  const raw = searchParams.get(clave);

  if (raw === null || raw.trim().length === 0) {
    return undefined;
  }

  const resultado = schema.safeParse(raw.trim());

  if (!resultado.success) {
    throw ApiError.badRequest(`El parámetro ${clave} no es válido`, formatZodIssues(resultado.error));
  }

  return resultado.data;
}

/**
 * Reads an optional free-text search term from the query string.
 *
 * `?buscar=juan` filters, `?buscar=` (or a blank value) does not. A blank box in
 * the UI must behave like no filter at all, so it degrades to `undefined`
 * instead of matching every row through an empty `%` pattern.
 *
 * The value is NOT trimmed here beyond the emptiness check: the repository
 * trims and caps it, so the two layers do not each invent their own
 * normalisation.
 *
 * A term that is only whitespace is treated as absent, which is the same
 * decision `parseEnumQuery` makes for a blank enum.
 */
export function parseBusquedaQuery(
  searchParams: URLSearchParams,
  clave: string = "buscar"
): string | undefined {
  const raw = searchParams.get(clave);

  if (raw === null || raw.trim().length === 0) {
    return undefined;
  }

  return raw;
}
