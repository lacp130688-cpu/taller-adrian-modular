/**
 * `POST /api/auth/bootstrap-admin` - creates the FIRST administrator.
 *
 * WHY IT REPLACED `/api/auth/register`
 * With public client registration, an unauthenticated endpoint that mints
 * ADMIN accounts would be a privilege-escalation hole. Register now creates
 * CLIENTE users only; the workshop owner is provisioned here instead.
 *
 * WHY A BARE TOKEN IN THE BODY
 * A brand new deployment has zero admins, so the classic chicken-and-egg
 * lockout applies: something must be able to create the first admin without
 * already being one. The shared secret `ADMIN_BOOTSTRAP_TOKEN` is that
 * something. It is deliberately not a JWT and not a role: it proves "the
 * operator who holds the .env file is calling", nothing more.
 *
 * OPERATIONS
 *   1. Set `ADMIN_BOOTSTRAP_TOKEN` in `.env` (see `.env.example`).
 *   2. Call this endpoint once to create the owner account.
 *   3. DELETE the variable from `.env`. While it exists, anybody who
 *      learns the token can mint admins. Without it the endpoint answers 503,
 *      which is the "permanently disabled" state.
 *
 * The token is compared against SHA-256 digests with `timingSafeEqual` so the
 * comparison takes the same time regardless of where the first differing byte
 * is; a plain `!==` would leak the secret byte by byte through response timing.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";
import { z } from "zod";

import {
  APELLIDOS_PERSONA_MENSAJE,
  APELLIDOS_PERSONA_REGEX,
  NOMBRES_PERSONA_MENSAJE,
  NOMBRES_PERSONA_REGEX,
  TELEFONO_MENSAJE,
  TELEFONO_REGEX,
  nombreCompletoPersona,
  partirNombreCompletoPersona,
} from "@/lib/validations/reglas";

import { parseBody } from "@/app/api/_lib/route-helpers";
import { CrearCuentaCompensada } from "@/auth/application/use-cases/crear-cuenta-compensada";
import type { GestionCuentasPort } from "@/auth/domain/ports/auth";
import { SupabaseGestionCuentasAdapter } from "@/auth/infrastructure/repositories/supabase-auth.adapter";
import { ApiError, ERROR_CODES } from "@/lib/errors/api-error";
import { handleApiError } from "@/lib/errors/error-handler";
import { created } from "@/lib/utils/response";

/** Supabase refuses anything shorter than 6 characters by default. */
const PASSWORD_MIN = 6;

const cuentas: GestionCuentasPort = new SupabaseGestionCuentasAdapter();
const crearCuenta = new CrearCuentaCompensada(cuentas);

/**
 * Body of the bootstrap request.
 *
 * `.strict()` (like every schema in this API): `role`, `app_metadata` and
 * `auth_uid` are rejected outright. The role here is hardcoded to ADMIN in
 * the handler, never read from the payload.
 *
 * The name follows the SAME rule as a customer name (`NOMBRE_PERSONA_REGEX`)
 * and the phone follows the SAME rule as a customer phone
 * (`TELEFONO_REGEX`): the owner is a person too, with a phone the workshop
 * calls like any other. The rule lives in `reglas.ts` so every gate in the
 * system applies the SAME one - a second gate with a weaker rule is a second
 * chance to be wrong.
 */
const BootstrapSchema = z
  .object({
    email: z.string({ required_error: "El correo electrónico es obligatorio" }).trim().min(1, "El correo electrónico es obligatorio").email("El correo electrónico no tiene un formato válido"),
    password: z.string({ required_error: "La contraseña es obligatoria" }).trim().min(PASSWORD_MIN, `La contraseña debe tener al menos ${PASSWORD_MIN} caracteres`),
    nombres: z.string().trim().regex(NOMBRES_PERSONA_REGEX, NOMBRES_PERSONA_MENSAJE).optional(),
    apellidos: z.string().trim().regex(APELLIDOS_PERSONA_REGEX, APELLIDOS_PERSONA_MENSAJE).optional(),
    nombre: z.string().trim().min(1).optional(),
    telefono: z.string({ required_error: "El teléfono es obligatorio" }).trim().regex(TELEFONO_REGEX, TELEFONO_MENSAJE),
    token: z.string({ required_error: "El token de bootstrap es obligatorio" }).min(1, "El token de bootstrap es obligatorio"),
  })
  .strict()
  .superRefine((data, ctx) => {
    let nombres = data.nombres?.trim(); let apellidos = data.apellidos?.trim();
    if ((!nombres || !apellidos) && data.nombre) { const p = partirNombreCompletoPersona(data.nombre); if (p) { nombres = nombres || p.nombres; apellidos = apellidos || p.apellidos; } }
    if (!nombres || !NOMBRES_PERSONA_REGEX.test(nombres)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['nombres'], message: NOMBRES_PERSONA_MENSAJE });
    if (!apellidos || !APELLIDOS_PERSONA_REGEX.test(apellidos)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['apellidos'], message: APELLIDOS_PERSONA_MENSAJE });
  })
  .transform((data) => {
    let nombres = data.nombres?.trim(); let apellidos = data.apellidos?.trim();
    if ((!nombres || !apellidos) && data.nombre) { const p = partirNombreCompletoPersona(data.nombre)!; nombres = nombres || p.nombres; apellidos = apellidos || p.apellidos; }
    return { ...data, nombres: nombres!, apellidos: apellidos!, nombre: nombreCompletoPersona(nombres!, apellidos!) };
  });

/**
 * Constant-time token comparison over SHA-256 digests.
 *
 * Hashing both sides first means equal-length digests regardless of the
 * secret's length, so `timingSafeEqual` never throws and never leaks the
 * length of the expected token either.
 */
function tokenCoincide(esperado: string, recibido: string): boolean {
  const esperadoHash = createHash("sha256").update(esperado, "utf8").digest();
  const recibidoHash = createHash("sha256").update(recibido, "utf8").digest();

  return timingSafeEqual(esperadoHash, recibidoHash);
}

export async function POST(request: NextRequest) {
  try {
    const cuerpo: unknown = await request.json();

    // Order matters. 1) "not configured" (503) must win over "wrong token"
    // (403), otherwise a deployment that never enabled bootstrap would leak
    // that a guessable token was tried. 2) The token is checked BEFORE the
    // full schema: a caller who cannot prove possession of the secret gets
    // nothing - not even field-level validation feedback.
    const esperado = process.env.ADMIN_BOOTSTRAP_TOKEN;

    if (typeof esperado !== "string" || esperado.trim().length === 0) {
      // 503, not 403: the endpoint is *disabled*, not rejecting credentials.
      // The distinction tells an operator "define la variable" instead of
      // "tu token está mal", which is exactly what they need to hear.
      throw new ApiError(
        "Bootstrap de administrador no configurado",
        503,
        ERROR_CODES.INTERNAL_ERROR,
        [
          "Defina ADMIN_BOOTSTRAP_TOKEN en .env para habilitar la creación del primer administrador.",
        ]
      );
    }

    const tokenRecibido =
      typeof cuerpo === "object" && cuerpo !== null && "token" in cuerpo
        ? (cuerpo as { token?: unknown }).token
        : undefined;

    if (typeof tokenRecibido !== "string" || !tokenCoincide(esperado.trim(), tokenRecibido)) {
      throw ApiError.forbidden("Token de bootstrap inválido");
    }

    const datos = parseBody(BootstrapSchema, cuerpo, "Datos de bootstrap inválidos");

    const cuenta = await crearCuenta.execute({
      email: datos.email,
      password: datos.password,
      nombre: datos.nombre,
      nombres: datos.nombres,
      apellidos: datos.apellidos,
      telefono: datos.telefono,
      role: "ADMIN",
    });

    return created(
      {
        email: datos.email,
        id: cuenta.id,
        id_cliente: cuenta.id_cliente,
        role: "ADMIN",
      },
      "Administrador creado"
    );
  } catch (error) {
    return handleApiError(error);
  }
}
