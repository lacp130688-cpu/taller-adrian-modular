/**
 * Zod schemas for `movimiento_inventario`, the stock ledger.
 *
 * The ledger is append-only: there is deliberately NO update schema, because a
 * stock movement is an accounting record. A mistake is corrected by posting a
 * compensating movement, never by rewriting history.
 *
 * See `cliente.validation.ts` for the folder-wide conventions (strict objects,
 * Spanish validation messages).
 */
import { z } from "zod";

import { TIPOS_MOVIMIENTO } from "@/types/api";

/** Turns a numeric string into a number; see `vehiculo.validation.ts`. */
function toNumberCandidate(value: unknown): unknown {
  if (typeof value === "string" && value.trim().length > 0) {
    return Number(value);
  }

  return value;
}

/** Required positive integer. `cantidad` is always positive, never negative. */
function enteroPositivo(etiqueta: string) {
  return z.preprocess(
    toNumberCandidate,
    z
      .number({
        required_error: `${etiqueta} es obligatorio`,
        invalid_type_error: `${etiqueta} debe ser un número`,
      })
      .int(`${etiqueta} debe ser un número entero`)
      .positive(`${etiqueta} debe ser mayor que cero`)
  );
}

/**
 * Optional `timestamptz` column, normalised to an ISO 8601 string.
 *
 * Accepts an ISO 8601 string or an epoch number in milliseconds. A JSON body
 * can only carry strings and numbers, so `Date` objects are intentionally not
 * accepted here.
 *
 * Normalising to a string (rather than keeping a `Date`) matters for typing:
 * the output type then matches `MovimientoInventarioInsert['fecha']`, so a
 * validated payload can be handed straight to `.insert(...)` with no cast.
 *
 * Absent or empty means "let the database stamp `now()`".
 */
const fechaSchema = z.preprocess(
  (value) => {
    if (value === null || value === undefined) {
      return undefined;
    }

    if (typeof value === "string") {
      return value.trim().length === 0 ? undefined : value.trim();
    }

    if (typeof value === "number" && Number.isFinite(value)) {
      const fromEpoch = new Date(value);
      // Convert to the string form the schema expects; a `Date` instance would
      // be rejected by `z.string()` as an invalid type.
      return Number.isNaN(fromEpoch.getTime()) ? value : fromEpoch.toISOString();
    }

    return value;
  },
  z
    .string({
      required_error: "La fecha es obligatoria",
      invalid_type_error: "La fecha debe ser una cadena de texto con formato ISO 8601",
    })
    .refine((value) => !Number.isNaN(Date.parse(value)), "La fecha no es una fecha/hora ISO 8601 válida")
    .transform((value) => new Date(Date.parse(value)).toISOString())
    .optional()
);

/**
 * Create payload for `POST /inventario/movimientos`.
 */
export const MovimientoInventarioCreateSchema = z
  .object({
    id_repuesto: enteroPositivo("El repuesto"),

    tipo: z.enum(TIPOS_MOVIMIENTO, { message: "El tipo de movimiento debe ser ENTRADA o SALIDA" }),

    // Positive by construction: `tipo` encodes the direction, so a negative
    // `cantidad` would be ambiguous (a negative SALIDA would add stock).
    cantidad: enteroPositivo("La cantidad"),

    fecha: fechaSchema,
  })
  .strict();

/** Validated create payload. */
export type MovimientoInventarioCreateInput = z.infer<typeof MovimientoInventarioCreateSchema>;

/**
 * Update payload shape, exported for symmetry with the other resources.
 *
 * WARNING: this schema is intentionally NOT wired to any route. A stock
 * movement is an accounting record, so a mistake must be corrected by posting a
 * compensating ENTRADA/SALIDA, never by rewriting the ledger in place. Use it
 * only if a business rule genuinely requires amending a movement, and never as
 * a shortcut for "fixing the stock".
 */
export const MovimientoInventarioUpdateSchema = MovimientoInventarioCreateSchema.partial();

/** Validated update payload. */
export type MovimientoInventarioUpdateInput = z.infer<typeof MovimientoInventarioUpdateSchema>;