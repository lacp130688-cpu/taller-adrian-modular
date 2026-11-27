/**
 * Zod schemas for the `cliente` resource.
 *
 * Normalized name model: `nombres` (1-3 tokens) + `apellidos` (1-2 tokens).
 * `nombre` (full display name) is accepted as a legacy INPUT and split into the
 * atomic parts. It is never written to the database: display names are computed
 * at the response boundary with `nombreCompletoPersona`.
 */
import { z } from "zod";
import { CLIENTE_RANGOS } from "@/types/api";
import {
  APELLIDOS_PERSONA_MENSAJE,
  APELLIDOS_PERSONA_REGEX,
  NOMBRE_PERSONA_MENSAJE,
  NOMBRE_PERSONA_REGEX,
  NOMBRES_PERSONA_MENSAJE,
  NOMBRES_PERSONA_REGEX,
  TELEFONO_MENSAJE,
  TELEFONO_REGEX,
  nombreCompletoPersona,
  partirNombreCompletoPersona,
} from "@/infrastructure/helpers/validations/reglas";

const NOMBRE_MAX = 120;
const EMAIL_MAX = 255;
const DIRECCION_MAX = 255;

const nombresSchema = z
  .string({ required_error: "Los nombres son obligatorios", invalid_type_error: "Los nombres deben ser texto" })
  .trim().min(1, "Los nombres son obligatorios").max(80, "Los nombres no pueden superar 80 caracteres")
  .regex(NOMBRES_PERSONA_REGEX, NOMBRES_PERSONA_MENSAJE);

const apellidosSchema = z
  .string({ required_error: "Los apellidos son obligatorios", invalid_type_error: "Los apellidos deben ser texto" })
  .trim().min(1, "Los apellidos son obligatorios").max(80, "Los apellidos no pueden superar 80 caracteres")
  .regex(APELLIDOS_PERSONA_REGEX, APELLIDOS_PERSONA_MENSAJE);

const emailSchema = z.string().trim().max(EMAIL_MAX, `El correo no puede superar ${EMAIL_MAX} caracteres`).email("El correo electrónico no tiene un formato válido").nullish();
const direccionSchema = z.string().trim().max(DIRECCION_MAX, `La dirección no puede superar ${DIRECCION_MAX} caracteres`).nullish();

/**
 * Customer rank. `null`/omitted means "not classified yet"; the three values
 * are the closed set from `CLIENTE_RANGOS`, so the API, the DB CHECK and the
 * TypeScript union cannot drift apart.
 */
const rangoSchema = z
  .enum(CLIENTE_RANGOS, {
    errorMap: () => ({ message: "El rango debe ser RECURRENTE, RECOMENDADO o CONOCIO" }),
  })
  .nullish();

function resolveNombre(data: { nombres?: string; apellidos?: string; nombre?: string }) {
  let nombres = data.nombres?.trim();
  let apellidos = data.apellidos?.trim();
  if ((!nombres || !apellidos) && data.nombre) {
    const partes = partirNombreCompletoPersona(data.nombre);
    if (partes) { nombres = nombres || partes.nombres; apellidos = apellidos || partes.apellidos; }
  }
  return { nombres, apellidos };
}

export const ClienteCreateSchema = z
  .object({
    nombres: nombresSchema.optional(),
    apellidos: apellidosSchema.optional(),
    nombre: z.string({ invalid_type_error: "El nombre debe ser texto" }).trim().min(1).max(NOMBRE_MAX).optional(),
    telefono: z.string({ required_error: "El teléfono es obligatorio", invalid_type_error: "El teléfono debe ser texto" }).trim().regex(TELEFONO_REGEX, TELEFONO_MENSAJE),
    email: emailSchema,
    direccion: direccionSchema,
    rango: rangoSchema,
  })
  .strict()
  .superRefine((data, ctx) => {
    const { nombres, apellidos } = resolveNombre(data);
    if (!nombres) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["nombres"], message: NOMBRES_PERSONA_MENSAJE });
    else if (!NOMBRES_PERSONA_REGEX.test(nombres)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["nombres"], message: NOMBRES_PERSONA_MENSAJE });
    if (!apellidos) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["apellidos"], message: APELLIDOS_PERSONA_MENSAJE });
    else if (!APELLIDOS_PERSONA_REGEX.test(apellidos)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["apellidos"], message: APELLIDOS_PERSONA_MENSAJE });
    if (nombres && apellidos) {
      const full = nombreCompletoPersona(nombres, apellidos);
      if (full.length > NOMBRE_MAX) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["nombres"], message: `El nombre completo no puede superar ${NOMBRE_MAX} caracteres` });
      if (!NOMBRE_PERSONA_REGEX.test(full)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["nombre"], message: NOMBRE_PERSONA_MENSAJE });
    }
  })
  .transform((data) => {
    const { nombres, apellidos } = resolveNombre(data);
    return {
      nombres: nombres!,
      apellidos: apellidos!,
      // Computed display string for callers that only need a name; not a column.
      nombre: nombreCompletoPersona(nombres!, apellidos!),
      telefono: data.telefono,
      email: data.email ?? null,
      direccion: data.direccion ?? null,
      rango: data.rango ?? null,
    };
  });

export const ClienteUpdateSchema = z
  .object({
    nombres: z.string().trim().min(1).max(80).regex(NOMBRES_PERSONA_REGEX, NOMBRES_PERSONA_MENSAJE).optional(),
    apellidos: z.string().trim().min(1).max(80).regex(APELLIDOS_PERSONA_REGEX, APELLIDOS_PERSONA_MENSAJE).optional(),
    nombre: z.string().trim().min(1).max(NOMBRE_MAX).optional(),
    telefono: z.string().trim().regex(TELEFONO_REGEX, TELEFONO_MENSAJE).optional(),
    email: emailSchema,
    direccion: direccionSchema,
    rango: rangoSchema,
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.nombre && (!data.nombres || !data.apellidos)) {
      const partes = partirNombreCompletoPersona(data.nombre);
      if (!partes && !NOMBRE_PERSONA_REGEX.test(data.nombre)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["nombre"], message: NOMBRE_PERSONA_MENSAJE });
    }
  })
  .transform((data) => {
    let nombres = data.nombres?.trim();
    let apellidos = data.apellidos?.trim();
    if (data.nombre && (!nombres || !apellidos)) {
      const partes = partirNombreCompletoPersona(data.nombre);
      if (partes) { nombres = nombres || partes.nombres; apellidos = apellidos || partes.apellidos; }
    }
    const out: Record<string, unknown> = {};
    if (nombres !== undefined) out.nombres = nombres;
    if (apellidos !== undefined) out.apellidos = apellidos;
    // `nombre` is a legacy input only: it was split above and must never reach
    // the database as a column.
    if (data.telefono !== undefined) out.telefono = data.telefono;
    if ("email" in data) out.email = data.email ?? null;
    if ("direccion" in data) out.direccion = data.direccion ?? null;
    if ("rango" in data) out.rango = data.rango ?? null;
    return out;
  });

export type ClienteCreateInput = z.infer<typeof ClienteCreateSchema>;
export type ClienteUpdateInput = z.infer<typeof ClienteUpdateSchema>;
