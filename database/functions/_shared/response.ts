/**
 * The canonical response envelope, identical to the Next.js REST API.
 *
 * The Edge Functions and `app/api/**` are two transports of ONE contract. A
 * client must not be able to tell from the response shape whether it called the
 * Next route or the Edge Function, so the two shapes are reproduced here instead
 * of inventing a Deno-flavoured one:
 *
 *   success -> `{ success: true,  data, message }`
 *   failure -> `{ success: false, error: { code, message, details } }`
 *
 * `code` stays English and machine-readable (safe to branch on); `message` and
 * `details` are always Spanish, because they are shown to the end user.
 *
 * Note that `details` is ALWAYS present, even when empty - a client that reads
 * `body.error.details.length` must not have to guard against `undefined`.
 */
import { corsHeaders } from "./cors.ts";

/**
 * Machine-readable error codes.
 *
 * Mirrors `ERROR_CODES` in `lib/errors/api-error.ts` and adds
 * `STOCK_INSUFICIENTE`, which the inventory flows need in order to tell a
 * business rejection apart from a generic conflict.
 */
export const ERROR_CODES = {
  BAD_REQUEST: "BAD_REQUEST",
  VALIDATION_ERROR: "VALIDATION_ERROR",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  DUPLICATE_RECORD: "DUPLICATE_RECORD",
  RELATION_ERROR: "RELATION_ERROR",
  INVALID_FORMAT: "INVALID_FORMAT",
  INTERNAL_ERROR: "INTERNAL_ERROR",
  DATABASE_ERROR: "DATABASE_ERROR",
  STOCK_INSUFICIENTE: "STOCK_INSUFICIENTE",
} as const;

/**
 * Union of every code above.
 *
 * `keyof typeof ERROR_CODES`, NOT `(typeof ERROR_CODES)[number]`: that indexed
 * access is only valid for arrays and tuples, and `ERROR_CODES` is an object
 * literal, so the numeric form fails to compile.
 */
export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

/** Failure envelope of a response. */
export interface ApiErrorBody {
  code: string;
  /** End-user facing text. Always Spanish. */
  message: string;
  /** Field level explanations. Always present, possibly empty. */
  details: string[];
}

/**
 * The error a function throws on purpose.
 *
 * `HttpError` is the Edge Function counterpart of `ApiError` in
 * `lib/errors/api-error.ts` and carries the same three things: the status to
 * answer with, the code, and the details. `Object.setPrototypeOf` is called
 * explicitly because the functions are compiled down to ES5 by the runtime
 * config, and a downlevelled `extends Error` silently breaks `instanceof` -
 * which would turn every intentional 401/404 into a generic 500.
 */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: string[];

  constructor(status: number, code: string, message: string, details: string[] = []) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.details = details;

    Object.setPrototypeOf(this, HttpError.prototype);

    // `Error.captureStackTrace` exists on V8 (so Deno has it) but is declared by
    // `@types/node`, which is not available in a Deno program. It is therefore
    // reached through a narrow local type instead of being called directly, and
    // the optional call keeps it safe on any runtime that lacks it.
    type ErrorWithCapture = ErrorConstructor & {
      captureStackTrace?: (target: object, constructor?: unknown) => void;
    };

    (Error as ErrorWithCapture).captureStackTrace?.(this, HttpError);
  }

  /** 400 - the request could not be understood or breaks a business rule. */
  static badRequest(message: string, details: string[] = []): HttpError {
    return new HttpError(400, ERROR_CODES.BAD_REQUEST, message, details);
  }

  /** 401 - missing, malformed or rejected credentials. */
  static unauthorized(message: string = "No autenticado", details: string[] = []): HttpError {
    return new HttpError(401, ERROR_CODES.UNAUTHORIZED, message, details);
  }

  /** 403 - authenticated, but the role does not allow the operation. */
  static forbidden(message: string = "Sin permisos", details: string[] = []): HttpError {
    return new HttpError(403, ERROR_CODES.FORBIDDEN, message, details);
  }

  /** 404 - the addressed resource does not exist. */
  static notFound(message: string = "Registro no encontrado", details: string[] = []): HttpError {
    return new HttpError(404, ERROR_CODES.NOT_FOUND, message, details);
  }

  /** 409 - the request conflicts with the current state. */
  static conflict(message: string = "Conflicto", details: string[] = []): HttpError {
    return new HttpError(409, ERROR_CODES.CONFLICT, message, details);
  }
}

/** Success envelope of a response. */
export interface ApiSuccess<TData> {
  success: true;
  data: TData;
  message: string;
}

/** 200 OK with the spec's success envelope. */
export function ok<TData>(data: TData, message: string): Response {
  const body: ApiSuccess<TData> = { success: true, data, message };

  return new Response(JSON.stringify(body), {
    status: 200,
    headers: jsonHeaders(),
  });
}

/**
 * 201 Created with the freshly persisted resource.
 *
 * Used by the two movement endpoints: both append a row to an append-only
 * ledger, so a 201 is the honest status - the resource did not replace anything.
 */
export function created<TData>(data: TData, message: string): Response {
  const body: ApiSuccess<TData> = { success: true, data, message };

  return new Response(JSON.stringify(body), {
    status: 201,
    headers: jsonHeaders(),
  });
}

/** Failure response built from its parts. */
export function error(
  status: number,
  code: string,
  message: string,
  details: string[] = []
): Response {
  const body = {
    success: false as const,
    error: { code, message, details },
  } satisfies { success: false; error: ApiErrorBody };

  return new Response(JSON.stringify(body), {
    status,
    headers: jsonHeaders(),
  });
}

/**
 * Reads a JSON request body.
 *
 * @throws {HttpError} 400 when the body is absent, is not valid JSON, or is not a
 *   JSON object. A body of `"12"` or `null` is rejected rather than accepted as
 *   a payload, because every endpoint here addresses fields by name and a scalar
 *   can only be a client bug.
 */
export async function parseJsonBody(req: Request): Promise<Record<string, unknown>> {
  let parsed: unknown;

  try {
    parsed = await req.json();
  } catch {
    throw HttpError.badRequest("Cuerpo de solicitud inválido", [
      "El cuerpo de la solicitud debe ser JSON válido.",
    ]);
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw HttpError.badRequest("Cuerpo de solicitud inválido", [
      "El cuerpo de la solicitud debe ser un objeto JSON.",
    ]);
  }

  return parsed as Record<string, unknown>;
}

/**
 * Turns ANY thrown value into the canonical failure envelope.
 *
 * Same funnel as `handleApiError` in `lib/errors/error-handler.ts`, and the same
 * hard rule: an internal detail NEVER reaches the client. PostgREST hints, stack
 * traces and connection strings are reconnaissance material, so anything
 * unrecognised is logged server side and answered with an opaque 500.
 */
export function handleError(err: unknown): Response {
  if (err instanceof HttpError) {
    return error(err.status, err.code, err.message, err.details);
  }

  if (isPostgrestError(err)) {
    return fromPostgrestError(err);
  }

  console.error("[edge] Unhandled error", err);

  return error(500, ERROR_CODES.INTERNAL_ERROR, "Error interno del servidor");
}

/**
 * Structural check for a PostgREST failure.
 *
 * `instanceof` alone is not enough: the object can cross a module boundary (or
 * the bundler can duplicate the class), so the shape is verified as well.
 */
function isPostgrestError(err: unknown): err is { code: string; message: string; details: string } {
  if (typeof err !== "object" || err === null) {
    return false;
  }

  const candidate = err as { code?: unknown; message?: unknown; details?: unknown };

  return (
    typeof candidate.code === "string" &&
    typeof candidate.message === "string" &&
    typeof candidate.details === "string"
  );
}

/** Maps a database failure onto the closest HTTP status. */
function fromPostgrestError(err: { code: string }): Response {
  switch (err.code) {
    // unique_violation
    case "23505":
      return error(409, ERROR_CODES.DUPLICATE_RECORD, "Ya existe un registro con esos datos", [
        "El valor ya está registrado y debe ser único.",
      ]);

    // foreign_key_violation
    case "23503":
      return error(409, ERROR_CODES.RELATION_ERROR, "La referencia asociada no es válida o está en uso", [
        "Verifique que el registro relacionado exista.",
      ]);

    // invalid_text_representation: malformed enum, bad UUID or bad date.
    case "22P02":
      return error(400, ERROR_CODES.INVALID_FORMAT, "Formato de dato inválido", [
        "El valor enviado no tiene un formato válido.",
      ]);

    // insufficient_privilege: RLS or grants denied the operation.
    case "42501":
      return error(403, ERROR_CODES.FORBIDDEN, "Sin permisos");

    // PostgREST: zero rows returned, i.e. `.single()` on an empty result.
    case "PGRST116":
      return error(404, ERROR_CODES.NOT_FOUND, "Registro no encontrado");

    // PostgREST: row level security prevented the request.
    case "PGRST301":
      return error(403, ERROR_CODES.FORBIDDEN, "Sin permisos");

    default:
      console.error("[edge] Unmapped PostgREST error", err);
      return error(500, ERROR_CODES.DATABASE_ERROR, "Error al acceder a la base de datos");
  }
}

/** JSON headers plus the CORS block. */
function jsonHeaders(): Record<string, string> {
  return {
    "Content-Type": "application/json; charset=utf-8",
    ...corsHeaders(),
  };
}