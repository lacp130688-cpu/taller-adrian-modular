/**
 * Zod schemas for the `comentario` resource (public customer reviews).
 *
 * See `cliente.validation.ts` for the folder-wide conventions (strict objects,
 * Spanish validation messages).
 *
 * WHY THERE IS NO `ComentarioUpdateSchema`
 * In the MVP a review is immutable: the workshop does not offer "edit my
 * review", and moderation is implemented as deletion by the mechanic, not as an
 * edit flow. Exposing a PATCH would therefore be an untested surface with no
 * caller. Adding it later is a one-liner
 * (`ComentarioCreateSchema.partial()`) and can then carry its own rules, e.g.
 * "you may not change the rating after it was posted" - rules that are worth
 * writing down in one place instead of guessing now.
 *
 * `id_cliente` is deliberately NOT part of the schema: the owner comes from the
 * JWT (`lib/auth/own.ts`), never from the request body.
 */
import { z } from "zod";

const COMENTARIO_MIN = 2;
const COMENTARIO_MAX = 1000;

/** Stars range, enforced here AND by a CHECK constraint in the database. */
const CALIFICACION_MIN = 1;
const CALIFICACION_MAX = 5;

/**
 * Create payload for `POST /api/comentarios`.
 *
 * The body carries only the two fields the customer writes; everything else
 * (`id`, `id_cliente`, `created_at`) is derived server side.
 */
export const ComentarioCreateSchema = z
  .object({
    calificacion: z
      .number({
        required_error: "La calificación es obligatoria",
        invalid_type_error: "La calificación debe ser un número",
      })
      .int("La calificación debe ser un número entero")
      .min(CALIFICACION_MIN, `La calificación debe estar entre ${CALIFICACION_MIN} y ${CALIFICACION_MAX}`)
      .max(CALIFICACION_MAX, `La calificación debe estar entre ${CALIFICACION_MIN} y ${CALIFICACION_MAX}`),

    comentario: z
      .string({
        required_error: "El comentario es obligatorio",
        invalid_type_error: "El comentario debe ser texto",
      })
      .trim()
      .min(COMENTARIO_MIN, `El comentario debe tener al menos ${COMENTARIO_MIN} caracteres`)
      .max(COMENTARIO_MAX, `El comentario no puede superar ${COMENTARIO_MAX} caracteres`),
  })
  .strict();

/** Validated create payload. */
export type ComentarioCreateInput = z.infer<typeof ComentarioCreateSchema>;
