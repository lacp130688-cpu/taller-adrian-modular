/**
 * Request schemas for the `consumo` lines of a service order.
 *
 * WHY THEY ARE HERE AND NOT IN `lib/validations`
 * `ServicioService` validates the same shapes internally, but its schemas are
 * module-private: they were written as an implementation detail of the service,
 * not as a request contract. Adding a second copy to the shared barrel would
 * create two schemas that have to be kept in sync by hand, and this route layer
 * is not allowed to modify the verified service layer. Two route files
 * (`servicios/[id]/consumos` and `consumos/[id]`) need the same shape, so it
 * lives in one place next to them instead of in either file.
 *
 * THE RULES MIRRORED HERE ARE NOT INVENTED
 * `cantidad` is a required positive integer and `id_repuesto` a required positive
 * integer, and a numeric string is coerced first. That matches what the service
 * accepts, so a payload this module rejects and a payload the service rejects
 * are the same set - a route must not be stricter than the layer behind it.
 *
 * `precio_unitario` is intentionally absent: the service always freezes the
 * current catalogue price on the consumption line, and letting a client send one
 * would defeat the guarantee that history is never re-priced.
 */
import { z } from "zod";

/** Turns a numeric string into a number, leaving every other value untouched. */
function toNumberCandidate(value: unknown): unknown {
  if (typeof value === "string" && value.trim().length > 0) {
    return Number(value);
  }

  return value;
}

/** Required positive integer: a foreign key or a quantity. */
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

/** Body of `POST /api/servicios/[id]/consumos`. */
export const ConsumoRegistroSchema = z
  .object({
    id_repuesto: enteroPositivo("El repuesto"),
    cantidad: enteroPositivo("La cantidad"),
  })
  .strict();

/**
 * Body of `PATCH /api/consumos/[id]`.
 *
 * Both fields are optional. When the part changes the service re-derives the
 * unit price from the catalogue; when only the quantity changes it keeps the
 * frozen price, so editing how much was used never re-prices history.
 */
export const ConsumoActualizacionSchema = ConsumoRegistroSchema.partial();
