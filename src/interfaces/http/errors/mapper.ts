import { ErrorAplicacion } from "@/application/errors/error-aplicacion";
import { ApiError } from "@/lib/errors/api-error";

/**
 * Converts a layer-neutral application error into the canonical HTTP error.
 *
 * All fields are forwarded unchanged, so `handleApiError` keeps producing the
 * same status and wire envelope. An undefined `datos` stays undefined, which
 * makes `ApiError.toJSON()` omit the key exactly as it does today.
 */
export function toApiError(error: ErrorAplicacion): ApiError {
  return new ApiError(
    error.message,
    error.statusCode,
    error.code,
    error.details,
    error.datos
  );
}
