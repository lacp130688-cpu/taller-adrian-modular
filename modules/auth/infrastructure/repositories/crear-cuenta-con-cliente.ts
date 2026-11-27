/**
 * Two-phase account creation used by the auth infrastructure adapter behind
 * `POST /api/auth/register` and `POST /api/auth/bootstrap-admin`.
 *
 * Both endpoints do the same two-phase write:
 *
 *   1. `auth.admin.createUser(...)` with the role in `app_metadata`.
 *   2. INSERT of the matching `cliente` row carrying `auth_uid`.
 *
 * WHY THE CLEANUP IN PHASE 2 MATTERS
 * Supabase Auth and Postgres are two different stores with no shared
 * transaction. If step 1 succeeds and step 2 fails (duplicate `cliente.email`,
 * connection drop, constraint added later), the account would exist with no
 * customer row behind it: the user could log in but could never be linked to
 * their data, and a retry of the same e-mail would answer 409 forever because
 * the auth user is what enforces e-mail uniqueness. So the insert failure is
 * compensated by `auth.admin.deleteUser(user.id)` and the original error is
 * rethrown - the whole registration either lands or leaves nothing behind.
 *
 * The compensation is best effort: if the delete also fails, the failure is
 * logged server side (never in the response) so an operator can clean it up.
 *
 * Only the failure path matters here; the role mapping lives in
 * `lib/auth/get-user.ts::resolveRole`.
 */
import type { AuthError } from "@supabase/supabase-js";

import { ApiError } from "@/lib/errors/api-error";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { SupabaseClienteVinculadoAdapter } from "@/auth/infrastructure/repositories/supabase-cliente-vinculado.adapter";
import type { UserRole } from "@/types/api";

/** Everything needed to create an auth user plus its customer row. */
export interface DatosCuenta {
  email: string;
  password: string;
  /** Full display name (legacy input, split by the caller; never persisted). */
  nombre?: string;
  nombres?: string;
  apellidos?: string;
  telefono: string;
  /** Role written to `app_metadata` AND `user_metadata` (see below). */
  role: UserRole;
}

/** The new auth user id and the id of the `cliente` row just linked to it. */
export interface CuentaCreada {
  id: string;
  id_cliente: number;
}

/**
 * Module-level adapter: both auth controllers reach this function through
 * `SupabaseGestionCuentasAdapter`, so adding a port parameter would change the
 * shared call shape asserted by the route tests. The adapter is stateless and
 * reads the environment only when `insertar` runs, so a singleton is safe.
 */
const clienteVinculado = new SupabaseClienteVinculadoAdapter();

/**
 * Translates a Supabase Auth failure into the API's error vocabulary.
 *
 * Messages are Spanish because they are end-user facing; the mapping keys on
 * the machine-readable `code`/`status` first and only falls back to matching
 * the English message, because GoTrue is not consistent about which of the two
 * it sets (`email_exists` arrives as 422 in some versions and 409 in others).
 *
 * @returns 409 for a duplicate e-mail, 400 for anything else that is the
 *          caller's mistake (weak password, malformed address), 500 otherwise.
 */
export function mapearErrorCreacionUsuario(error: AuthError): ApiError {
  const codigo = typeof error.code === "string" ? error.code : "";
  const mensaje = typeof error.message === "string" ? error.message : "";

  const esDuplicado =
    codigo === "email_exists" ||
    error.status === 409 ||
    /already (registered|been registered)|already exists/i.test(mensaje);

  if (esDuplicado) {
    return ApiError.conflict("El correo ya está registrado", [
      "Utilice otro correo o inicie sesión con el existente.",
    ]);
  }

  const esDebil = codigo === "weak_password" || /password/i.test(mensaje);

  // 400/422 from GoTrue are always caller mistakes; anything else is a fault
  // and must not leak the English driver message into the response.
  if (esDebil || error.status === 400 || error.status === 422) {
    return ApiError.badRequest("No se pudo registrar el usuario", [
      esDebil
        ? "La contraseña debe tener al menos 6 caracteres y ser más segura."
        : "Verifique los datos enviados.",
    ]);
  }

  return ApiError.internal();
}

/**
 * Creates the auth user and its linked `cliente` row, or nothing at all.
 *
 * The role is written to BOTH metadata blobs on purpose: `app_metadata` is
 * server-only (a service role key is required to write it) and is what
 * `resolveRole` reads first, while `user_metadata` is user-writable and is
 * kept in sync only as a fallback. Writing just `user_metadata` would let
 * anyone who reaches the Supabase dashboard promote themselves to ADMIN.
 *
 * `email_confirm: true` skips the confirmation e-mail, which this workshop has
 * never configured: a user who just typed a password must be able to log in.
 *
 * @throws {ApiError}   mapped auth failure (409/400/500).
 * @throws {PostgrestError} the insert failure, AFTER compensating the auth user.
 */
export async function crearCuentaConCliente(datos: DatosCuenta): Promise<CuentaCreada> {
  const admin = getSupabaseAdmin();

  const { data, error } = await admin.auth.admin.createUser({
    email: datos.email,
    password: datos.password,
    email_confirm: true,
    app_metadata: { role: datos.role },
    user_metadata: { role: datos.role },
  });

  if (error !== null) {
    throw mapearErrorCreacionUsuario(error);
  }

  const usuario = data.user;

  if (usuario === null || usuario === undefined) {
    throw ApiError.internal();
  }

  const nombres = (datos.nombres ?? "").trim() || null;
  const apellidos = (datos.apellidos ?? "").trim() || null;
  const { data: fila, error: insertError } = await clienteVinculado.insertar({
    nombres,
    apellidos,
    telefono: datos.telefono,
    email: datos.email,
    auth_uid: usuario.id,
  });

  if (insertError !== null || fila === null) {
    // Compensation: never leave an auth user with no customer row behind it.
    const { error: deleteError } = await admin.auth.admin.deleteUser(usuario.id);

    if (deleteError !== null) {
      // Logged, not returned: the operator needs to know the auth user id to
      // clean up, and the client only cares that the registration failed.
      console.error(
        `[auth] No se pudo deshacer la creación del usuario ${usuario.id}:`,
        deleteError.message
      );
    }

    // `insertError` is the real cause when present; a null row with no error
    // means driver and server disagreed, which is a fault (same rule as
    // `assertSingle` in the repository layer).
    throw insertError ?? new Error("Expected exactly one row after inserting cliente");
  }

  return { id: usuario.id, id_cliente: fila.id };
}
