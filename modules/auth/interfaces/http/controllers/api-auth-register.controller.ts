/**
 * `POST /api/auth/register` - public sign-up of a CUSTOMER.
 *
 * WHAT CHANGED (and why)
 * This endpoint used to bootstrap the first administrator; the system now has
 * public client registration, so it creates CLIENTE accounts only. The first
 * ADMIN is created through `POST /api/auth/bootstrap-admin` (token-protected),
 * never through this unauthenticated path - otherwise anyone could mint an
 * admin by calling register.
 *
 * FLOW
 *   1. Validate the body (`.strict()`, so `role`, `auth_uid`, `id_cliente`...
 *      are rejected: the role of a new account is a server decision).
 *   2. Look for a customer that already holds the same e-mail local part or
 *      the same phone. If there is one, the registration is rejected HERE,
 *      before any account exists - see `rechazarDuplicadoFuerte`.
 *   3. `auth.admin.createUser` with `role = CLIENTE` in `app_metadata`.
 *   4. INSERT of the `cliente` row with `auth_uid = user.id`.
 *   5. If step 4 fails, the auth user of step 3 is deleted (compensating
 *      action) so no orphan account survives - see `crearCuentaConCliente`.
 *   6. 201 with `{ email, id, id_cliente }`.
 *
 * ERROR CONTRACT
 *   - duplicate e-mail  -> 409 "El correo ya está registrado"
 *   - possible duplicate-> 409 "Ya existe una cuenta con estos datos"
 *     (without disclosing the existing customer's data: this endpoint is
 *     public)
 *   - weak password     -> 400
 *   - anything else     -> opaque 500
 *
 * WHY THE ANON/ADMIN SPLIT IS NOT A PROBLEM HERE
 * Creating an auth user requires the service role key, and that same key
 * writes the customer row; password verification still happens only on the
 * anon client (`/api/auth/login`), so this endpoint never authenticates
 * anybody - it only provisions.
 */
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
import { ApiError } from "@/lib/errors/api-error";
import { handleApiError } from "@/lib/errors/error-handler";
import { ClienteService } from "@/cliente/application/use-cases/cliente.service";
import { SupabaseClienteRepository } from "@/cliente/infrastructure/repositories/supabase-cliente.repository";
import { created } from "@/lib/utils/response";

/** Supabase refuses anything shorter than 6 characters by default. */
const PASSWORD_MIN = 6;

/**
 * The service is a module-level singleton, exactly like in
 * `app/api/clientes/route.ts`: it holds no state and touches the environment
 * only when a query actually runs.
 */
const clientes = new ClienteService(new SupabaseClienteRepository());
const cuentas: GestionCuentasPort = new SupabaseGestionCuentasAdapter();
const crearCuenta = new CrearCuentaCompensada(cuentas);

/**
 * Body of the public registration request.
 *
 * `.strict()` so a client cannot smuggle in `role`, `auth_uid` or
 * `email_confirm`: `nombre` and `telefono` are required because a customer
 * without a reachable phone cannot be called back by the workshop.
 *
 * WHY `nombre` HAS ITS OWN REGEX HERE AND NOT ONLY IN `ClienteCreateSchema`
 * This endpoint is PUBLIC and it does NOT reuse the client schema: it has its
 * own body, because a public sign-up must not accept the fields only an
 * administrator may set. That made it a SECOND gate with a weaker rule - it
 * only checked `.min(2)`, so a customer could sign up as "Juan2 Perez" while
 * the admin panel rejected the same name. The rule now lives in `reglas.ts`
 * and both gates apply the SAME one: the client-side check in `registro.js`
 * is a convenience, this is the gate that counts.
 */
const RegisterSchema = z
  .object({
    nombres: z.string({ required_error: "Los nombres son obligatorios" }).trim().min(1, "Los nombres son obligatorios").regex(NOMBRES_PERSONA_REGEX, NOMBRES_PERSONA_MENSAJE).optional(),
    apellidos: z.string({ required_error: "Los apellidos son obligatorios" }).trim().min(1, "Los apellidos son obligatorios").regex(APELLIDOS_PERSONA_REGEX, APELLIDOS_PERSONA_MENSAJE).optional(),
    nombre: z.string().trim().min(1).optional(), // legacy compat
    telefono: z.string({ required_error: "El teléfono es obligatorio" }).trim().regex(TELEFONO_REGEX, TELEFONO_MENSAJE),
    email: z.string({ required_error: "El correo electrónico es obligatorio" }).trim().min(1, "El correo electrónico es obligatorio").email("El correo electrónico no tiene un formato válido"),
    password: z.string({ required_error: "La contraseña es obligatoria" }).min(PASSWORD_MIN, `La contraseña debe tener al menos ${PASSWORD_MIN} caracteres`),
  })
  .strict()
  .superRefine((data, ctx) => {
    let nombres = data.nombres?.trim();
    let apellidos = data.apellidos?.trim();
    if ((!nombres || !apellidos) && data.nombre) {
      const partes = partirNombreCompletoPersona(data.nombre);
      if (partes) { nombres = nombres || partes.nombres; apellidos = apellidos || partes.apellidos; }
    }
    if (!nombres || !NOMBRES_PERSONA_REGEX.test(nombres)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['nombres'], message: NOMBRES_PERSONA_MENSAJE });
    if (!apellidos || !APELLIDOS_PERSONA_REGEX.test(apellidos)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['apellidos'], message: APELLIDOS_PERSONA_MENSAJE });
  })
  .transform((data) => {
    let nombres = data.nombres?.trim();
    let apellidos = data.apellidos?.trim();
    if ((!nombres || !apellidos) && data.nombre) {
      const partes = partirNombreCompletoPersona(data.nombre)!;
      nombres = nombres || partes.nombres; apellidos = apellidos || partes.apellidos;
    }
    return { ...data, nombres: nombres!, apellidos: apellidos!, nombre: nombreCompletoPersona(nombres!, apellidos!) };
  });

export async function POST(request: NextRequest) {
  try {
    const body = parseBody(RegisterSchema, await request.json(), "No se pudo registrar el cliente");
    await rechazarDuplicadoFuerte(body);
    const cuenta = await crearCuenta.execute({
      nombre: body.nombre,
      nombres: body.nombres,
      apellidos: body.apellidos,
      telefono: body.telefono,
      email: body.email,
      password: body.password,
      role: "CLIENTE",
    });
    return created(
      { email: body.email, id: cuenta.id, id_cliente: cuenta.id_cliente },
      "Cliente registrado"
    );
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * Rejects the registration when the data points to a customer that already
 * exists, BEFORE any account is created.
 *
 * The check runs here, and not inside `crearCuentaConCliente`, so a rejected
 * registration leaves NOTHING behind: no auth user to compensate and no
 * customer row to delete.
 *
 * ONLY THE STRONG SIGNALS BLOCK (`email_local` and `telefono`). A similar
 * NAME is not enough: two different people can legitimately be called
 * "Juan Perez", and a public endpoint must not turn a homonym into a
 * rejection.
 *
 * The answer NEVER carries the candidate's data. This endpoint is public:
 * telling an anonymous caller the name, the e-mail or the phone of an
 * existing customer would turn it into a directory of the workshop's clients.
 *
 * @throws {ApiError} 409 when a strong signal matches.
 */
async function rechazarDuplicadoFuerte(body: { nombre: string; nombres?: string; apellidos?: string; telefono: string; email: string }) {
  const duplicados = await clientes.detectarPosiblesDuplicados({
    nombre: body.nombre,
    telefono: body.telefono,
    email: body.email,
  });

  const bloqueantes = duplicados.filter(
    (duplicado) =>
      duplicado.senales.includes("email_local") || duplicado.senales.includes("telefono")
  );

  if (bloqueantes.length === 0) {
    return;
  }

  throw ApiError.posibleDuplicado(
    "Ya existe una cuenta con estos datos",
    ["Inicie sesión con la cuenta existente o comuníquese con el taller para asociar sus datos."]
  );
}
