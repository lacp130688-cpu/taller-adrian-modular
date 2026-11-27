/**
 * Zod schemas for the `servicio_mecanico` resource.
 *
 * See `cliente.validation.ts` for the folder-wide conventions (strict objects,
 * Spanish validation messages, `Update = Create.partial()`).
 */
import { z } from "zod";

const DESCRIPCION_MAX = 500;

/** Turns a numeric string into a number; see `vehiculo.validation.ts`. */
function toNumberCandidate(value: unknown): unknown {
  if (typeof value === "string" && value.trim().length > 0) {
    return Number(value);
  }

  return value;
}

/** Required positive integer, used for the vehicle foreign key. */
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
 * Optional positive integer for a nullable foreign key, e.g. `id_cita`.
 *
 * `null` is preserved as `null` so a partial update can unlink an order from
 * its appointment; an absent or blank key resolves to `undefined`, which the
 * create schema treats as "no link" and the update schema skips.
 */
function enteroPositivoOpcional(etiqueta: string) {
  return z.preprocess(
    (value) => {
      if (value === null || value === undefined) {
        return value;
      }

      if (typeof value === "string" && value.trim().length === 0) {
        return undefined;
      }

      return typeof value === "string" ? Number(value) : value;
    },
    z
      .number({
        required_error: `${etiqueta} es obligatoria`,
        invalid_type_error: `${etiqueta} debe ser un número`,
      })
      .int(`${etiqueta} debe ser un número entero`)
      .positive(`${etiqueta} debe ser mayor que cero`)
      .nullable()
      .optional()
  );
}

/**
 * Optional non-negative amount with a create-time default, e.g. `tiempo_trabajo`.
 *
 * `tiempo_trabajo` is measured in hours and may be fractional: the column is
 * `NUMERIC(12,2)` and the receipt renders fractions (see `formatHoras`, "2,5 h"),
 * so up to two decimals are accepted to match storage.
 *
 * `.optional()` lives INSIDE the preprocess wrapper, which is what makes an
 * absent key resolve to `undefined` (and then to the default) instead of being
 * coerced to `0` by `Number(undefined) === NaN`.
 */
function numeroNoNegativoOpcional(etiqueta: string, defaultValue: number) {
  return z.preprocess(
    toNumberCandidate,
    z
      .number({
        required_error: `${etiqueta} es obligatorio`,
        invalid_type_error: `${etiqueta} debe ser un número`,
      })
      .min(0, `${etiqueta} no puede ser negativo`)
      .multipleOf(0.01, `${etiqueta} admite hasta 2 decimales`)
      .default(defaultValue)
  );
}

/**
 * Optional non-negative amount, e.g. `mano_obra`.
 *
 * Money arrives from the client as a JSON number, but query-string and form
 * encoded sources deliver it as a string, so the numeric string case is
 * normalised up front.
 */
function montoNoNegativo(etiqueta: string, defaultValue: number) {
  return z.preprocess(
    toNumberCandidate,
    z
      .number({
        required_error: `${etiqueta} es obligatorio`,
        invalid_type_error: `${etiqueta} debe ser un número`,
      })
      .min(0, `${etiqueta} no puede ser negativo`)
      .default(defaultValue)
  );
}

/** Rejects calendar-invalid dates such as `2024-02-31`; see `cita.validation.ts`. */
function esFechaReal(isoDate: string): boolean {
  const parsed = Date.parse(`${isoDate}T00:00:00.000Z`);

  if (Number.isNaN(parsed)) {
    return false;
  }

  return new Date(parsed).toISOString().slice(0, 10) === isoDate;
}

/** Optional `date` column, normalised to `YYYY-MM-DD`. */
const fechaSchema = z.preprocess(
  (value) => {
    if (value === null || value === undefined) {
      return undefined;
    }

    if (typeof value === "string" && value.trim().length === 0) {
      return undefined;
    }

    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? value : value.toISOString().slice(0, 10);
    }

    if (typeof value === "number" && Number.isFinite(value)) {
      return new Date(value).toISOString().slice(0, 10);
    }

    return typeof value === "string" ? value.trim().slice(0, 10) : value;
  },
  z
    .string({
      required_error: "La fecha es obligatoria",
      invalid_type_error: "La fecha debe ser texto",
    })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha debe tener el formato YYYY-MM-DD")
    .refine(esFechaReal, "La fecha no existe en el calendario")
    .optional()
);

/**
 * Create payload for `POST /servicios`.
 *
 * `id_cita` is optional: it links the order to the appointment ("visita") that
 * originated it. An order created by hand may leave it out, in which case the
 * order is stored unlinked (`id_cita === null`).
 *
 * `concluido_at` and `concluido_por` are deliberately absent: closing (and
 * reopening) an order is a dedicated state transition, not a field the admin
 * form may write. Use `POST /servicios/:id/concluir` and
 * `POST /servicios/:id/reabrir`; `.strict()` keeps those keys rejected here.
 */
export const ServicioMecanicoCreateSchema = z
  .object({
    id_vehiculo: enteroPositivo("El vehículo"),

    id_cita: enteroPositivoOpcional("La visita"),

    descripcion: z
      .string()
      .trim()
      .max(DESCRIPCION_MAX, `La descripción no puede superar ${DESCRIPCION_MAX} caracteres`)
      .nullish(),

    mano_obra: montoNoNegativo("La mano de obra", 0),

    tiempo_trabajo: numeroNoNegativoOpcional("El tiempo de trabajo", 0),

    fecha: fechaSchema,
  })
  .strict();

/**
 * Update payload for `PUT|PATCH /servicios/:id`.
 * `id` and `created_at` are not part of the schema and are rejected.
 */
export const ServicioMecanicoUpdateSchema = ServicioMecanicoCreateSchema.partial();

/** Validated create payload. */
export type ServicioMecanicoCreateInput = z.infer<typeof ServicioMecanicoCreateSchema>;

/** Validated update payload. */
export type ServicioMecanicoUpdateInput = z.infer<typeof ServicioMecanicoUpdateSchema>;