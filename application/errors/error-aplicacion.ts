/**
 * Layer-neutral application error.
 *
 * `application` cannot import the HTTP error class, so use cases and services
 * may throw this value instead. The HTTP boundary maps it to `ApiError`
 * without changing status, code, message, details or payload.
 *
 * Legacy services keep throwing `ApiError` until their own migration cut;
 * nothing is migrated by introducing this class.
 */
export class ErrorAplicacion extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details: string[];
  readonly datos?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode: number,
    code: string,
    details: string[] = [],
    datos?: Record<string, unknown>
  ) {
    super(message);

    this.name = "ErrorAplicacion";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.datos = datos;

    // The project targets ES5; downleveled Error subclasses lose `instanceof`.
    Object.setPrototypeOf(this, ErrorAplicacion.prototype);
  }
}
