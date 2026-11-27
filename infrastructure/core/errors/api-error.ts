/**
 * The throwable application error and the machine-readable error code catalogue.
 *
 * `ApiError` is the ONLY error a route handler is allowed to throw on purpose.
 * Everything else that escapes (Zod, PostgREST, runtime surprises) is funnelled
 * through `handleApiError` so no internal detail ever reaches a client.
 */

/**
 * Machine-readable error codes.
 *
 * Stable and safe to branch on from a client. Note that `message` is the
 * human-readable, Spanish, end-user facing text, while `code` stays English.
 */
export const ERROR_CODES = {
  BAD_REQUEST: "BAD_REQUEST",
  VALIDATION_ERROR: "VALIDATION_ERROR",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  DUPLICATE_RECORD: "DUPLICATE_RECORD",
  /** The new customer resembles an existing one: the caller may force it. */
  POSIBLE_DUPLICADO: "POSIBLE_DUPLICADO",
  /** The requested appointment slot already holds another active appointment. */
  HORARIO_OCUPADO: "HORARIO_OCUPADO",
  /** The requested slot is inside a `horario_bloqueado` range. */
  HORARIO_BLOQUEADO: "HORARIO_BLOQUEADO",
  /** The appointment is cancelled, so it can no longer be confirmed. */
  CITA_CANCELADA: "CITA_CANCELADA",
  /** The appointment was already attended, so confirming it is meaningless. */
  CITA_YA_ATENDIDA: "CITA_YA_ATENDIDA",
  RELATION_ERROR: "RELATION_ERROR",
  INVALID_FORMAT: "INVALID_FORMAT",
  INTERNAL_ERROR: "INTERNAL_ERROR",
  DATABASE_ERROR: "DATABASE_ERROR",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

/**
 * Default end-user messages, always in Spanish (business rule of the spec).
 * Callers may override `message` when they can add useful context.
 */
export const DEFAULT_ERROR_MESSAGES = {
  badRequest: "Datos inválidos",
  validation: "Datos inválidos",
  unauthorized: "No autenticado",
  forbidden: "Sin permisos",
  notFound: "Registro no encontrado",
  conflict: "Conflicto",
  horarioOcupado: "La franja horaria solicitada ya está ocupada. Elija otro horario",
  horarioBloqueado: "El horario solicitado está bloqueado por el taller. Elija otro horario",
  internal: "Error interno del servidor",
} as const;

/**
 * An error that carries the HTTP status and the API error payload it maps to.
 *
 * Defaults are chosen so that a thrown `ApiError` always produces a sensible
 * response even when the caller supplies no extra information.
 */
export class ApiError extends Error {
  /** HTTP status to answer with. */
  readonly statusCode: number;

  /** Machine-readable code, one of {@link ERROR_CODES} by convention. */
  readonly code: string;

  /** Field level explanations. Always an array, possibly empty. */
  readonly details: string[];

  /**
   * Optional structured payload attached to the error.
   *
   * It exists for the errors whose answer is DATA and not only text: the
   * possible-duplicate conflict returns the list of candidate customers so
   * the administrator can decide. It is OPTIONAL and it is omitted from the
   * response when it is not defined, so every other error keeps exactly the
   * payload it had.
   *
   * A public endpoint must NEVER put another customer's data here.
   */
  readonly datos?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode: number,
    code: string,
    details: string[] = [],
    datos?: Record<string, unknown>
  ) {
    super(message);

    this.name = "ApiError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.datos = datos;

    // Required because this project compiles with the default ES5 target.
    // Downleveled `class ... extends Error` breaks the prototype chain, which
    // would make `instanceof ApiError` silently return false in
    // `handleApiError` - and every error would degrade into a generic 500.
    Object.setPrototypeOf(this, ApiError.prototype);

    if (typeof Error.captureStackTrace === "function") {
      Error.captureStackTrace(this, ApiError);
    }
  }

  /** Serialises this error into the wire format defined in `types/api.ts`. */
  toJSON(): {
    success: false;
    error: {
      code: string;
      message: string;
      details: string[];
      datos?: Record<string, unknown>;
    };
  } {
    const error: {
      code: string;
      message: string;
      details: string[];
      datos?: Record<string, unknown>;
    } = {
      code: this.code,
      message: this.message,
      details: this.details,
    };

    // The key is added ONLY when there is a payload: an error without data
    // must serialise exactly as it did before this field existed.
    if (this.datos !== undefined) {
      error.datos = this.datos;
    }

    return {
      success: false,
      error,
    };
  }

  /** 400 - the request could not be understood or violates a business rule. */
  static badRequest(message: string = DEFAULT_ERROR_MESSAGES.badRequest, details: string[] = []): ApiError {
    return new ApiError(message, 400, ERROR_CODES.BAD_REQUEST, details);
  }

  /** 400 - payload failed schema validation. */
  static validation(message: string = DEFAULT_ERROR_MESSAGES.validation, details: string[] = []): ApiError {
    return new ApiError(message, 400, ERROR_CODES.VALIDATION_ERROR, details);
  }

  /** 401 - missing, malformed or invalid credentials. */
  static unauthorized(message: string = DEFAULT_ERROR_MESSAGES.unauthorized, details: string[] = []): ApiError {
    return new ApiError(message, 401, ERROR_CODES.UNAUTHORIZED, details);
  }

  /** 403 - authenticated but not allowed to perform the operation. */
  static forbidden(message: string = DEFAULT_ERROR_MESSAGES.forbidden, details: string[] = []): ApiError {
    return new ApiError(message, 403, ERROR_CODES.FORBIDDEN, details);
  }

  /** 404 - the addressed resource does not exist. */
  static notFound(message: string = DEFAULT_ERROR_MESSAGES.notFound, details: string[] = []): ApiError {
    return new ApiError(message, 404, ERROR_CODES.NOT_FOUND, details);
  }

  /** 409 - the request conflicts with the current state. */
  static conflict(message: string = DEFAULT_ERROR_MESSAGES.conflict, details: string[] = []): ApiError {
    return new ApiError(message, 409, ERROR_CODES.CONFLICT, details);
  }

  /**
   * 409 - the new customer resembles one that already exists.
   *
   * A dedicated code because the client reacts to it differently from a plain
   * conflict: the administrator gets the list of candidates and can repeat the
   * request with `forzar: true` to create the customer anyway.
   *
   * @param details One line per candidate (or one explanation).
   * @param datos   Structured payload, e.g. `{ posibles_duplicados: [...] }`.
   *                It is OMITTED from the response when it is not defined, so
   *                a public endpoint can answer the same conflict without
   *                disclosing anybody else's data.
   */
  static posibleDuplicado(
    message: string = "Posible cliente duplicado",
    details: string[] = [],
    datos?: Record<string, unknown>
  ): ApiError {
    return new ApiError(message, 409, ERROR_CODES.POSIBLE_DUPLICADO, details, datos);
  }

  /**
   * 409 - another active appointment already occupies the requested slot.
   *
   * A dedicated code (instead of plain `CONFLICT`) because the client reacts to
   * it by re-offering the day's free slots, which is a different reaction from
   * a duplicate-name conflict.
   *
   * @param details One line per overlapping appointment (fecha/hora/duración).
   */
  static horarioOcupado(
    message: string = DEFAULT_ERROR_MESSAGES.horarioOcupado,
    details: string[] = []
  ): ApiError {
    return new ApiError(message, 409, ERROR_CODES.HORARIO_OCUPADO, details);
  }

  /** 409 - the requested slot falls inside a mechanic's blocked range. */
  static horarioBloqueado(
    message: string = DEFAULT_ERROR_MESSAGES.horarioBloqueado,
    details: string[] = []
  ): ApiError {
    return new ApiError(message, 409, ERROR_CODES.HORARIO_BLOQUEADO, details);
  }

  /** 500 - unexpected server side failure. Never expose internals in here. */
  static internal(message: string = DEFAULT_ERROR_MESSAGES.internal, details: string[] = []): ApiError {
    return new ApiError(message, 500, ERROR_CODES.INTERNAL_ERROR, details);
  }
}

/** Type guard for {@link ApiError}. Safe against non-Error throwables. */
export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}