/**
 * API contract primitives shared by every layer of the backend.
 *
 * The database "enums" are modelled as frozen string arrays plus a derived
 * union type instead of TypeScript `enum`s. Two reasons:
 *   1. The arrays can be handed straight to `z.enum(...)`, so the runtime
 *      validators and the compile-time unions can never drift apart.
 *   2. String unions erase at runtime, which keeps payloads and DB rows plain
 *      strings instead of numeric enum members.
 */

/** Appointment states allowed in `cita_mecanica.estado`. */
export const CITA_ESTADOS = ["PROGRAMADA", "ATENDIDA", "CANCELADA"] as const;
export type CitaEstado = (typeof CITA_ESTADOS)[number];

/**
 * Filter values accepted by `GET /api/servicios?estado=`.
 *
 * DERIVED, not stored: `servicio_mecanico` has no `estado` column. An order is
 * "pendiente" while nobody has recorded any work on it - `mano_obra` and
 * `tiempo_trabajo` both at 0, which is the shape `CitaService` leaves it in when
 * attending an appointment generates it - and "atendida" once the mechanic has
 * loaded either figure without closing the work. "concluida" means the work was
 * closed (`concluido_at IS NOT NULL`) and the order is frozen.
 *
 * Closed orders never appear as "pendiente" or "atendida": the two open filters
 * require `concluido_at IS NULL`, so each order falls into exactly one bucket.
 *
 * It lives here, next to the closed sets above, so the route validator and the
 * repository predicate cannot drift apart.
 */
export const SERVICIO_ESTADOS_FILTRO = ["pendiente", "atendida", "concluida"] as const;
export type ServicioEstadoFiltro = (typeof SERVICIO_ESTADOS_FILTRO)[number];

/**
 * Part/insumo categories allowed in `repuesto_insumo.tipo`.
 *
 * Vehicle-system taxonomy (owner approved): 11 categories replacing the old
 * 4-value set. Kept in sync with `repuesto_insumo_tipo_check` by
 * `supabase/migrations/0002_categorias_y_motivo.sql`.
 */
export const TIPOS_REPUESTO = [
  "FRENOS",
  "MOTOR",
  "SUSPENSION_DIRECCION",
  "TRANSMISION",
  "ELECTRICO_ILUMINACION",
  "FILTROS",
  "ACEITES_LUBRICANTES",
  "REFRIGERACION",
  "CARROCERIA",
  "INSUMOS",
  "OTROS",
] as const;
export type TipoRepuesto = (typeof TIPOS_REPUESTO)[number];

/** Inventory movement kinds allowed in `movimiento_inventario.tipo`. */
export const TIPOS_MOVIMIENTO = ["ENTRADA", "SALIDA"] as const;
export type TipoMovimiento = (typeof TIPOS_MOVIMIENTO)[number];

/**
 * Kinds of agenda block allowed in `horario_bloqueado.tipo`.
 *
 * GENERAL closes the agenda for any reason. ABASTECIMIENTO marks a range the
 * mechanic reserved to go buy parts and supplies, so the panel reminds him to
 * register what he bought before the range ends. Kept in sync with
 * `horario_bloqueado_tipo_chk` by
 * `supabase/migrations/0019_bloqueo_abastecimiento.sql`.
 */
export const TIPOS_HORARIO_BLOQUEADO = ["GENERAL", "ABASTECIMIENTO"] as const;
export type TipoHorarioBloqueado = (typeof TIPOS_HORARIO_BLOQUEADO)[number];

/** Roles resolved from Supabase auth metadata. */
export const USER_ROLES = ["ADMIN", "CLIENTE"] as const;
export type UserRole = (typeof USER_ROLES)[number];

/**
 * Customer rank allowed in `cliente.rango`.
 *
 * RECURRENTE  - comes back periodically for repairs on his vehicle(s).
 * RECOMENDADO - arrived through a RECURRENTE customer's recommendation.
 * CONOCIO     - has a family or friendship relationship with the mechanic.
 *
 * Kept in sync with `cliente_rango_chk` by
 * `supabase/migrations/0020_cliente_rango.sql`.
 */
export const CLIENTE_RANGOS = ["RECURRENTE", "RECOMENDADO", "CONOCIO"] as const;
export type ClienteRango = (typeof CLIENTE_RANGOS)[number];

/** Inclusive PostgREST window; `null` disables pagination. */
export interface RangoPaginado {
  from: number | null;
  to: number | null;
}

/** `{ data, total }` envelope returned by every list operation. */
export interface Paginado<TData> {
  data: TData[];
  total: number;
}

/** Body of a successful response. */
export interface ApiSuccess<TData> {
  success: true;
  data: TData;
  message: string;
}

/** Nested `error` payload of a failed response. */
export interface ApiErrorBody {
  /** Machine-readable code, e.g. `VALIDATION_ERROR`. Safe to branch on. */
  code: string;
  /** Human-readable, end-user facing description. Always in Spanish. */
  message: string;
  /** Field-level explanations. Always present, possibly empty. */
  details: string[];
  /**
   * Optional structured payload, e.g. the list of possible duplicate
   * customers. It is present ONLY on the errors that carry data: the key is
   * omitted from the response when the error has no payload.
   */
  datos?: Record<string, unknown>;
}

/**
 * Body of a failed response.
 *
 * NOTE: this is the *wire* shape. The throwable `ApiError` class lives in
 * `lib/errors/api-error.ts`; the two share a name but are different things.
 * Import this one aliased when both are needed in the same module.
 */
export interface ApiError {
  success: false;
  error: ApiErrorBody;
}

/** Every response returned by a route handler is one of these two shapes. */
export type ApiResponse<TData> = ApiSuccess<TData> | ApiError;

/** Narrows an `unknown` thrown value to an {@link ApiSuccess}. */
export function isApiSuccess<TData>(value: unknown): value is ApiSuccess<TData> {
  return (
    typeof value === "object" &&
    value !== null &&
    "success" in value &&
    (value as { success?: unknown }).success === true
  );
}

/** Narrows an `unknown` value to an {@link ApiError} payload. */
export function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === "object" &&
    value !== null &&
    "success" in value &&
    (value as { success?: unknown }).success === false
  );
}