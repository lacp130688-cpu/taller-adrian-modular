/**
 * Response helpers that guarantee the success envelope of the spec.
 *
 * `{ success: true, data, message }` is produced here and nowhere else, so the
 * wire format cannot drift between endpoints.
 */
import { NextResponse } from "next/server";

import type { ApiSuccess } from "@/types/api";

/** Fallback used when a caller does not provide a `message`. */
export const DEFAULT_SUCCESS_MESSAGE = "Operación completada";

/**
 * 200 OK (or any explicit success status) with a payload.
 *
 * @param data    Payload to serialise under `data`.
 * @param message End-user facing confirmation text, in Spanish.
 * @param status  Success status, defaults to 200. Use 201 via {@link created}.
 */
export function ok<TData>(
  data: TData,
  message: string = DEFAULT_SUCCESS_MESSAGE,
  status: number = 200
): NextResponse {
  const body: ApiSuccess<TData> = {
    success: true,
    data,
    message,
  };

  return NextResponse.json(body, { status });
}

/**
 * 201 Created with the freshly persisted resource.
 */
export function created<TData>(
  data: TData,
  message: string = "Recurso creado"
): NextResponse {
  return ok<TData>(data, message, 201);
}

/**
 * 204 No Content.
 *
 * A 204 must carry no body at all - not even an empty JSON envelope - hence the
 * raw `NextResponse` instead of `NextResponse.json(...)`.
 */
export function noContent(): NextResponse {
  return new NextResponse(null, { status: 204 });
}