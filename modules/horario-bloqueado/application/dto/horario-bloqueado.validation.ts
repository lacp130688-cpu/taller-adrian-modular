/**
 * Zod schemas for the `horario_bloqueado` resource.
 *
 * Follows the folder-wide conventions (see `cliente.validation.ts`): strict
 * objects, Spanish validation messages, `Update = Create.partial()`, and every
 * date/time normalised to the exact string PostgREST expects.
 *
 * NOTE ON `Update = partial()`: an update may legitimately change only
 * `motivo`, so every field is optional. The cost is that `hora_inicio` could
 * arrive without `hora_fin` (or vice versa), which would invert or collapse the
 * range against the stored value - `HorarioBloqueadoService` therefore
 * validates the MERGED range, not the payload alone.
 */
import { z } from "zod";

import { TIPOS_HORARIO_BLOQUEADO } from "@/types/api";
import { esFechaReal } from "@/application/helpers/horario";

/** 24-hour `HH:mm`, validated without pulling in a date library. */
const HORA_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const MOTIVO_MAX = 255;

/**
 * Reminder window for an `ABASTECIMIENTO` block.
 *
 * Below 5 minutes the warning arrives when the mechanic is already packing up;
 * above 2 hours it stops being a reminder and becomes noise. The database has
 * the same range in `horario_bloqueado_recordatorio_chk`.
 */
const RECORDATORIO_MIN = 5;
const RECORDATORIO_MAX = 120;
const RECORDATORIO_DEFAULT = 15;

/** Field label reused to keep the three messages consistent. */
function horaSchema(etiqueta: string) {
  return z
    .string({
      required_error: `${etiqueta} es obligatoria`,
      invalid_type_error: `${etiqueta} debe ser texto`,
    })
    .trim()
    .regex(HORA_PATTERN, `${etiqueta} debe tener el formato HH:mm`);
}

/**
 * Required `date` column, normalised to `YYYY-MM-DD`.
 *
 * Accepts a `Date`, an epoch number or an ISO string (including a full
 * timestamp) and truncates to the date part, so every accepted input converges
 * on the single format PostgREST expects - the same normalisation
 * `cita.validation.ts` applies to `fecha`.
 */
const fechaSchema = z.preprocess(
  (value) => {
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
 * Reminder lead time, in minutes.
 *
 * Accepts a numeric string because an HTML form sends the raw input value; an
 * empty string means "not sent", so the default applies instead of failing with
 * a confusing "must be a number".
 */
const recordatorioSchema = z.preprocess(
  (value) => {
    if (typeof value === "string") {
      const texto = value.trim();

      return texto.length > 0 ? Number(texto) : undefined;
    }

    return value;
  },
  z
    .number({
      invalid_type_error: "El aviso previo debe ser un número de minutos",
    })
    .int("El aviso previo debe ser un número entero de minutos")
    .min(RECORDATORIO_MIN, `El aviso previo no puede ser menor a ${RECORDATORIO_MIN} minutos`)
    .max(RECORDATORIO_MAX, `El aviso previo no puede superar ${RECORDATORIO_MAX} minutos`)
    .default(RECORDATORIO_DEFAULT)
);

/**
 * Create payload for `POST /api/horarios-bloqueados`.
 *
 * `hora_fin > hora_inicio` is a business rule, not a format rule: it depends on
 * both values together and is enforced by the service with a 400 in Spanish.
 */
export const HorarioBloqueadoCreateSchema = z
  .object({
    fecha: fechaSchema,

    hora_inicio: horaSchema("La hora de inicio"),

    hora_fin: horaSchema("La hora de fin"),

    motivo: z
      .string()
      .trim()
      .max(MOTIVO_MAX, `El motivo no puede superar ${MOTIVO_MAX} caracteres`)
      .nullish(),

    tipo: z
      .enum(TIPOS_HORARIO_BLOQUEADO, {
        // Derived from the array so the message can never drift from the enum.
        message: `El tipo de bloqueo debe ser uno de: ${TIPOS_HORARIO_BLOQUEADO.join(", ")}`,
      })
      .default("GENERAL"),

    recordatorio_minutos: recordatorioSchema,
  })
  .strict();

/**
 * Update payload for `PUT|PATCH /api/horarios-bloqueados/:id`.
 * `id` and `created_at` are not part of the schema and are rejected.
 */
export const HorarioBloqueadoUpdateSchema = HorarioBloqueadoCreateSchema.partial();

/**
 * Query of `GET /api/horarios-bloqueados/conflictos`.
 *
 * Only the three coordinates of the candidate range travel: the endpoint
 * answers "which appointments would stay inside this block?", nothing else.
 * `motivo`, `tipo` and `recordatorio_minutos` are irrelevant to that question,
 * so they are rejected as unknown keys instead of silently ignored.
 */
export const HorarioBloqueadoConflictosQuerySchema = z
  .object({
    fecha: fechaSchema,
    hora_inicio: horaSchema("La hora de inicio"),
    hora_fin: horaSchema("La hora de fin"),
  })
  .strict();

/**
 * Body of `POST /api/horarios-bloqueados/abastecimiento` (acknowledge a
 * reminder). Only the id travels: the acknowledgement time is set by the
 * server, never by the caller.
 */
export const AbastecimientoAtenderSchema = z
  .object({
    id: z
      .number({
        required_error: "El id del bloqueo es obligatorio",
        invalid_type_error: "El id del bloqueo debe ser un número",
      })
      .int("El id del bloqueo debe ser un número entero")
      .positive("El id del bloqueo debe ser mayor que cero"),
  })
  .strict();

/** Validated create payload. */
export type HorarioBloqueadoCreateInput = z.infer<typeof HorarioBloqueadoCreateSchema>;

/** Validated query of the conflict check. */
export type HorarioBloqueadoConflictosQuery = z.infer<
  typeof HorarioBloqueadoConflictosQuerySchema
>;

/** Validated update payload. */
export type HorarioBloqueadoUpdateInput = z.infer<typeof HorarioBloqueadoUpdateSchema>;

/** Validated acknowledgement payload. */
export type AbastecimientoAtenderInput = z.infer<typeof AbastecimientoAtenderSchema>;
