/**
 * Zod schemas for the `cita_mecanica` resource.
 *
 * See `cliente.validation.ts` for the folder-wide conventions (strict objects,
 * Spanish validation messages, `Update = Create.partial()`).
 */
import { z } from "zod";

import { CITA_ESTADOS } from "@/types/api";

const DESCRIPCION_MAX = 500;

/** 24-hour `HH:mm`, validated without pulling in a date library. */
const HORA_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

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
 * Rejects dates that do not exist in the calendar, such as `2024-02-31`.
 *
 * A regex alone is not enough: `Date.parse` happily rolls over an overflow day
 * into the next month, so the only reliable check is to parse the value and
 * verify that it round-trips back to the same string.
 */
function esFechaReal(isoDate: string): boolean {
  const parsed = Date.parse(`${isoDate}T00:00:00.000Z`);

  if (Number.isNaN(parsed)) {
    return false;
  }

  return new Date(parsed).toISOString().slice(0, 10) === isoDate;
}

/**
 * Required `date` column, normalised to `YYYY-MM-DD`.
 *
 * Accepts a `Date` (from tests or internal callers) or an epoch number, and
 * truncates a full ISO timestamp to its date part, so every accepted input
 * converges on the single format PostgREST expects.
 *
 * REQUIRED: an appointment without a date cannot be placed on the agenda, and
 * the slot rules (no double booking, no blocked range) need a date to check.
 */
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
);

/**
 * Required `time` column, `HH:mm`.
 *
 * REQUIRED for the same reason as `fecha`: the slot machinery
 * (`hora` + `duracion_minutos`) is what detects double bookings, and a
 * nullable `hora` would silently opt an appointment out of that check.
 */
const horaSchema = z
  .string({
    required_error: "La hora es obligatoria",
    invalid_type_error: "La hora debe ser texto",
  })
  .trim()
  .regex(HORA_PATTERN, "La hora debe tener el formato HH:mm");

/**
 * Create payload for `POST /citas`.
 */
export const CitaMecanicaCreateSchema = z
  .object({
    id_vehiculo: enteroPositivo("El vehículo"),

    fecha: fechaSchema,

    hora: horaSchema,

    /**
     * Slot length in minutes. OPTIONAL here: when absent the flow defaults to
     * `FRANJA_MINUTOS` (60) in `CitaService.crear`, not in the schema, so the
     * service can log/report which value it resolved.
     *
     * The minimum is 60 by workshop rule ("rango de entre una hora") and 480
     * (8h) is the sanity ceiling for a single appointment.
     */
    duracion_minutos: z
      .number({
        required_error: "La duración es obligatoria",
        invalid_type_error: "La duración debe ser un número",
      })
      .int("La duración debe ser un número entero")
      .min(60, "La duración mínima es 1 hora")
      .max(480, "La duración máxima es 8 horas")
      .optional(),

    descripcion: z
      .string()
      .trim()
      .max(DESCRIPCION_MAX, `La descripción no puede superar ${DESCRIPCION_MAX} caracteres`)
      .nullish(),

    // Defaults to PROGRAMADA, mirroring the column default in the database.
    estado: z
      .enum(CITA_ESTADOS, { message: "El estado de la cita debe ser PROGRAMADA, ATENDIDA o CANCELADA" })
      .default("PROGRAMADA"),
  })
  .strict();

/**
 * Update payload for `PUT|PATCH /citas/:id`.
 * `id` and `created_at` are not part of the schema and are rejected.
 */
export const CitaMecanicaUpdateSchema = CitaMecanicaCreateSchema.partial();

/** Validated create payload. */
export type CitaMecanicaCreateInput = z.infer<typeof CitaMecanicaCreateSchema>;

/** Validated update payload. */
export type CitaMecanicaUpdateInput = z.infer<typeof CitaMecanicaUpdateSchema>;