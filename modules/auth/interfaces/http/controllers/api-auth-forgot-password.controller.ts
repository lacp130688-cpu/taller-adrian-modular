/**
 * `POST /api/auth/forgot-password` - solicita recuperación de contraseña.
 *
 * Uses Supabase Auth (`resetPasswordForEmail`) as the recovery engine through `AutenticacionAnonPort`.
 * Respuesta siempre genérica para no revelar si el correo existe.
 */
import { NextRequest } from "next/server";
import { z } from "zod";

import { handleApiError } from "@/lib/errors/error-handler";
import type { AutenticacionAnonPort } from "@/auth/domain/ports/auth";
import { SupabaseAutenticacionAnonAdapter } from "@/auth/infrastructure/repositories/supabase-auth.adapter";
import { ok } from "@/lib/utils/response";

import { parseBody } from "@/app/api/_lib/route-helpers";

const autenticacionAnon: AutenticacionAnonPort = new SupabaseAutenticacionAnonAdapter();

const ForgotPasswordSchema = z
  .object({
    email: z
      .string({ required_error: "El correo electrónico es obligatorio" })
      .trim()
      .min(1, "El correo electrónico es obligatorio")
      .email("El correo electrónico no tiene un formato válido"),
  })
  .strict();

function frontendBaseUrl(): string {
  const configured =
    process.env.FRONTEND_URL ||
    process.env.NEXT_PUBLIC_FRONTEND_URL ||
    process.env.PUBLIC_FRONTEND_URL;
  const base = typeof configured === "string" && configured.trim().length > 0
    ? configured.trim().replace(/\/+$/, "")
    : "https://taller-adrian-modular.lacp130688.workers.dev";
  return base;
}

export async function POST(request: NextRequest) {
  try {
    const body = parseBody(
      ForgotPasswordSchema,
      await request.json(),
      "Datos inválidos"
    );

    const redirectTo = `${frontendBaseUrl()}/restablecer-contrasena.html`;
    const { error } = await autenticacionAnon.solicitarRecuperacion(body.email, redirectTo);

    // No revelar si el correo existe o si falló el envío: respuesta genérica.
    if (error) {
      console.error("forgot-password resetPasswordForEmail:", error.message);
    }

    return ok(
      { requested: true },
      "Si el correo está registrado, recibirá un enlace para restablecer su contraseña."
    );
  } catch (error) {
    return handleApiError(error);
  }
}
