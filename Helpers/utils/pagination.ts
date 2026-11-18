/**
 * Query string pagination translated into a PostgREST `.range(from, to)` call.
 *
 * Usage:
 *
 * ```ts
 * const { from, to } = parsePagination(request.nextUrl.searchParams);
 * let query = supabase.from("cliente").select("*");
 * if (from !== null && to !== null) query = query.range(from, to);
 * ```
 */

/** Bounds applied when the client does not ask for something specific. */
export const PAGINATION_DEFAULTS = {
  /** Page size used when neither `limit` nor `pageSize` is provided. */
  limit: 50,
  /** Hard ceiling: a client can never request more than this in one round trip. */
  maxLimit: 100,
  /** Hard floor: negative offsets are meaningless. */
  offset: 0,
} as const;

/**
 * A pagination window ready for PostgREST.
 *
 * `from`/`to` are `null` when pagination was explicitly disabled with
 * `limit=0`, which is how an endpoint offers "return everything". In every
 * other case they are inclusive bounds, with `to === from + limit - 1`.
 */
export interface PaginationParams {
  from: number | null;
  to: number | null;
  limit: number;
  offset: number;
}

/**
 * Parses a non-negative integer, or returns `null` when unusable.
 *
 * Malformed input is treated as absent rather than as an error: this helper has
 * no error channel, and a junk `?limit=abc` should degrade to the default page
 * size instead of breaking an otherwise healthy list endpoint.
 */
function parseNonNegativeInt(raw: string | null): number | null {
  if (raw === null) {
    return null;
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }

  // `Number` would happily accept "0x10", "1e3" and " 12 "; require plain digits.
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }

  const parsed = Number.parseInt(trimmed, 10);

  return Number.isSafeInteger(parsed) ? parsed : null;
}

/**
 * Resolves the effective page size.
 *
 * `limit=0` is meaningful: it opts out of pagination entirely.
 */
function resolveLimit(searchParams: URLSearchParams): number {
  const requested =
    parseNonNegativeInt(searchParams.get("limit")) ??
    parseNonNegativeInt(searchParams.get("pageSize"));

  if (requested === null) {
    return PAGINATION_DEFAULTS.limit;
  }

  return Math.min(requested, PAGINATION_DEFAULTS.maxLimit);
}

/**
 * Resolves the effective offset.
 *
 * Both styles are supported: `offset` wins, and `page` (1-based, usually paired
 * with `pageSize`) is translated when `offset` is absent.
 */
function resolveOffset(searchParams: URLSearchParams, limit: number): number {
  const explicitOffset = parseNonNegativeInt(searchParams.get("offset"));
  if (explicitOffset !== null) {
    return explicitOffset;
  }

  const rawPage = parseNonNegativeInt(searchParams.get("page"));
  if (rawPage === null) {
    return PAGINATION_DEFAULTS.offset;
  }

  // `page` is 1-based, so a page below 1 means "the first page".
  const page = Math.max(rawPage, 1);

  return page * limit - limit;
}

/**
 * Turns request search params into a validated PostgREST range.
 *
 * Recognised params: `limit` (or `pageSize`), `offset` (or `page`).
 * Out of range values are clamped, malformed values fall back to the default.
 */
export function parsePagination(searchParams: URLSearchParams): PaginationParams {
  const limit = resolveLimit(searchParams);
  const offset = resolveOffset(searchParams, limit);

  // `limit=0` means "no pagination": hand back nulls so callers can skip
  // `.range(...)` entirely.
  if (limit === 0) {
    return { from: null, to: null, limit, offset };
  }

  return {
    from: offset,
    to: offset + limit - 1,
    limit,
    offset,
  };
}