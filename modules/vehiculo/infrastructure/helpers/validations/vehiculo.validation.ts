/**
 * Zod schemas for the `vehiculo` resource.
 *
 * See `cliente.validation.ts` for the folder-wide conventions (strict objects,
 * Spanish validation messages, `Update = Create.partial()`).
 */
import { z } from "zod";

import {
  canonizarMarcaVehiculo,
  MARCA_MAX,
  MODELO_VEHICULO_MENSAJE,
  MODELO_VEHICULO_REGEX,
  PLACA_MAX,
  PLACA_MENSAJE,
  PLACA_REGEX,
} from "@/infrastructure/helpers/validations/reglas";

const MODELO_MAX = 80;

/** Plausible model-year window. Wide on purpose: it only rejects typos. */
const ANIO_MIN = 1900;
const ANIO_MAX = 2100;

/**
 * Closed catalog of accepted vehicle colors.
 *
 * `color` is a CLASSIFICATION, not a description, so it uses a controlled
 * vocabulary instead of free text. Free text cannot be told apart from junk:
 * `safafafa` is as "letters-only" as `Turquesa`, so no format rule (regex,
 * length, capitalize) can reject it. Only a reference list both rejects garbage
 * and makes the column groupable ("show every red vehicle").
 *
 * This array is the single source of truth for the backend. The SQL migration
 * (0007) and the `<select>` options in the frontend mirror it, and
 * `tests/Unit/validations/color-catalog.test.ts` fails if any of them drifts.
 */
export const COLORES_VEHICULO = [
  "Blanco",
  "Blanco perlado",
  "Negro",
  "Gris",
  "Gris oscuro",
  "Gris claro",
  "Plata",
  "Rojo",
  "Rojo oscuro",
  "Azul",
  "Azul oscuro",
  "Azul claro",
  "Verde",
  "Verde oscuro",
  "Amarillo",
  "Naranja",
  "Beige",
  "Marrón",
  "Dorado",
  "Champagne",
  "Vinotinto",
  "Morado",
  "Rosa",
  "Bronce",
  "Turquesa",
] as const;

/** One of the accepted vehicle colors. */
export type ColorVehiculo = (typeof COLORES_VEHICULO)[number];

/**
 * Turns a numeric string into a number, leaving every other value untouched.
 *
 * `z.coerce.number()` is deliberately NOT used on its own: coercion runs
 * `Number(value)` before Zod can inspect the input, so a missing field would
 * become `NaN` and be reported as "invalid type" instead of "required". Doing
 * the conversion here keeps `required_error` and `invalid_type_error` usable.
 */
function toNumberCandidate(value: unknown): unknown {
  if (typeof value === "string" && value.trim().length > 0) {
    return Number(value);
  }

  return value;
}

/**
 * Required positive integer: a foreign key or a quantity.
 */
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
 * Optional model year. Nullable on purpose, so `.optional()` is used: clients
 * clear the column with `null`, and rejecting `null` would be wrong.
 *
 * `null` and `""` are mapped to `undefined` before validation, because
 * `Number(null)` and `Number("")` are both `0`, which would otherwise fail the
 * `>= 1900` range check with a misleading message. Numeric strings are
 * converted at the same time, so `anio: "2015"` from a query string or a form
 * encoded body is accepted just like the JSON number `2015`.
 */
const anioSchema = z.preprocess(
  (value) => {
    if (value === null) {
      return undefined;
    }

    if (typeof value === "string") {
      const trimmed = value.trim();
      return trimmed.length === 0 ? undefined : Number(trimmed);
    }

    return value;
  },
  z
    .number({
      required_error: "El año es obligatorio",
      invalid_type_error: "El año debe ser un número",
    })
    .int("El año debe ser un número entero")
    .min(ANIO_MIN, `El año no puede ser menor a ${ANIO_MIN}`)
    .max(ANIO_MAX, `El año no puede ser mayor a ${ANIO_MAX}`)
    .optional()
);

/**
 * Create payload for `POST /vehiculos`.
 */
export const VehiculoCreateSchema = z
  .object({
    id_cliente: enteroPositivo("El cliente"),

    placa: z
      .string({
        required_error: "La placa es obligatoria",
        invalid_type_error: "La placa debe ser texto",
      })
      .trim()
      .toUpperCase()
      .regex(PLACA_REGEX, PLACA_MENSAJE)
      .min(1, "La placa es obligatoria")
      .max(PLACA_MAX, `La placa no puede superar ${PLACA_MAX} caracteres`),

    // A known make typed in any casing is folded onto its canonical entry
    // (`suzuki` -> `Suzuki`); anything else is kept as the owner wrote it. The
    // transform runs LAST because nothing can be chained after it - length is
    // checked on the raw text, which is the same length modulo invisible chars.
    marca: z
      .string()
      .trim()
      .max(MARCA_MAX, `La marca no puede superar ${MARCA_MAX} caracteres`)
      .transform(canonizarMarcaVehiculo)
      .nullish(),

    modelo: z
      .string()
      .trim()
      .min(2, MODELO_VEHICULO_MENSAJE)
      .max(MODELO_MAX, `El modelo no puede superar ${MODELO_MAX} caracteres`)
      .regex(MODELO_VEHICULO_REGEX, MODELO_VEHICULO_MENSAJE)
      .nullish(),

    anio: anioSchema,

    color: z.preprocess(
      (value) => (typeof value === "string" ? value.trim() : value),
      z.enum(COLORES_VEHICULO, {
        errorMap: () => ({ message: "Elegí un color de la lista" }),
      })
    ),
  })
  .strict();

/**
 * Update payload for `PUT|PATCH /vehiculos/:id`.
 * `id` and `created_at` are not part of the schema and are rejected.
 */
export const VehiculoUpdateSchema = VehiculoCreateSchema.partial();

/** Validated create payload. */
export type VehiculoCreateInput = z.infer<typeof VehiculoCreateSchema>;

/** Validated update payload. */
export type VehiculoUpdateInput = z.infer<typeof VehiculoUpdateSchema>;