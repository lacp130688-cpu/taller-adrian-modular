/**
 * Single funnel that turns ANY thrown value into the canonical error response.
 *
 * Every route handler should end with:
 *
 * ```ts
 * try { ... } catch (error) { return handleApiError(error); }
 * ```
 *
 * Design rule that matters here: a client never sees an internal message.
 * Unexpected failures are logged on the server and answered with a generic
 * Spanish 500, because PostgREST hints, stack traces and connection strings are
 * reconnaissance material for an attacker.
 */
import { PostgrestError } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { ZodError } from "zod";

// Aliased: `ApiError` here is the wire shape, not the throwable class.
import type { ApiError as ApiErrorResponse } from "@/types/api";

import { ApiError, DEFAULT_ERROR_MESSAGES, ERROR_CODES } from "./api-error";

/**
 * Structural check for a PostgREST failure.
 *
 * `instanceof` alone is not enough: the object may cross a module boundary (or a
 * bundler may duplicate the class), so the shape is verified too. Only reached
 * for values that already carry a PostgREST `code`, which keeps the risk of a
 * false positive negligible.
 */
function isPostgrestError(error: unknown): error is PostgrestError {
  if (error instanceof PostgrestError) {
    return true;
  }

  if (typeof error !== "object" || error === null) {
    return false;
  }

  const candidate = error as Partial<PostgrestError>;

  return (
    typeof candidate.code === "string" &&
    typeof candidate.message === "string" &&
    typeof candidate.details === "string"
  );
}

/** Builds the response body for a given error. */
function toErrorResponse(error: ApiError): NextResponse {
  // The class already knows its status and payload.
  const body: ApiErrorResponse = error.toJSON();

  return NextResponse.json(body, { status: error.statusCode });
}

/** Translates a ZodError into a 400 with one detail line per issue. */
function fromZodError(error: ZodError): NextResponse {
  const details = error.issues.map((issue) => {
    // Schemas are `.strict()`, so an unknown key (typically `id` or `created_at`
    // sent by mistake) surfaces here with Zod's default English message. Replace
    // it, because this text is end-user facing.
    if (issue.code === "unrecognized_keys") {
      return `Campo${issue.keys.length > 1 ? "s" : ""} no permitido${issue.keys.length > 1 ? "s" : ""}: ${issue.keys.join(", ")}`;
    }

    const path = issue.path.join(".");
    return path.length > 0 ? `${path}: ${issue.message}` : issue.message;
  });

  return toErrorResponse(ApiError.validation(DEFAULT_ERROR_MESSAGES.validation, details));
}

/**
 * Maps a database failure onto the closest HTTP status.
 *
 * Only the documented, safe subset of Postgres/PostgREST codes is translated;
 * everything else becomes an opaque 500.
 */
function fromPostgrestError(error: PostgrestError): NextResponse {
  switch (error.code) {
    // unique_violation
    case "23505":
      return toErrorResponse(
        ApiError.conflict("Ya existe un registro con esos datos", [
          "El valor ya está registrado y debe ser único.",
        ])
      );

    // foreign_key_violation: parent row missing, or still referenced.
    case "23503":
      return toErrorResponse(
        ApiError.conflict("La referencia asociada no es válida o está en uso", [
          "Verifique que el registro relacionado exista.",
        ])
      );

    // invalid_text_representation: malformed enum / bad UUID / bad date.
    case "22P02":
      return toErrorResponse(
        new ApiError(
          "Formato de dato inválido",
          400,
          ERROR_CODES.INVALID_FORMAT,
          ["El valor enviado no tiene un formato válido."]
        )
      );

    // insufficient_privilege: RLS or grants denied the operation.
    case "42501":
      return toErrorResponse(ApiError.forbidden());

    // PostgREST: JSON requested but zero (or many) rows returned, i.e. .single()
    // on an empty result.
    case "PGRST116":
      return toErrorResponse(ApiError.notFound());

    // PostgREST: row level security prevented the request.
    case "PGRST301":
      return toErrorResponse(ApiError.forbidden());

    default:
      console.error("[handleApiError] Unmapped PostgREST error", error);
      return toErrorResponse(ApiError.internal());
  }
}

/** Logs unexpected failures server side and answers with an opaque 500. */
function fromUnknownError(error: unknown): NextResponse {
  // A malformed JSON body throws SyntaxError from `request.json()`. That is a
  // client mistake, not a server fault, so it must not become a 500.
  if (error instanceof SyntaxError) {
    return toErrorResponse(ApiError.badRequest("El cuerpo de la petición no es un JSON válido"));
  }

  console.error("[handleApiError] Unhandled error", error);

  return toErrorResponse(ApiError.internal());
}

/**
 * Converts any thrown value into the canonical `ApiError` HTTP response.
 *
 * Never throws: if building the response itself fails, a hard-coded fallback is
 * returned so a route handler can always `return handleApiError(error)`.
 */
export function handleApiError(error: unknown): NextResponse {
  try {
    if (error instanceof ApiError) {
      return toErrorResponse(error);
    }

    if (error instanceof ZodError) {
      return fromZodError(error);
    }

    if (isPostgrestError(error)) {
      return fromPostgrestError(error);
    }

    return fromUnknownError(error);
  } catch (handlingFailure) {
    console.error("[handleApiError] Failed while handling an error", handlingFailure);

    return NextResponse.json(
      {
        success: false,
        error: {
          code: ERROR_CODES.INTERNAL_ERROR,
          message: DEFAULT_ERROR_MESSAGES.internal,
          details: [],
        },
      } satisfies ApiErrorResponse,
      { status: 500 }
    );
  }
}