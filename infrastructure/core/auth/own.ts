/**
 * Ownership resolution: turns a verified JWT into "which customer row?".
 *
 * WHY THIS EXISTS
 * `getUser` answers `{ userId, email, role }` and deliberately knows nothing
 * about tables. Self-service endpoints (`/api/auth/me`, `/api/clientes/me`)
 * need the next step: for a CLIENTE, which `cliente` row does this account own?
 * That lookup belongs in one place, because every endpoint that resolves it
 * independently is one endpoint that forgets a check.
 *
 * THE LINK IS `cliente.auth_uid`
 * The column was added by `supabase/migrations/0001_capacidades_extendidas.sql`
 * at the user's express request (the original spec forbade linking `cliente`
 * to `auth.users`). A row with `auth_uid = NULL` is a customer with no account
 * (created by the admin) or an account with no customer row (old account).
 *
 * NO ERROR ON A MISSING ROW
 * A CLIENTE without a linked `cliente` row is a valid, expected state: that
 * user can log in and view `/api/auth/me`, but has no profile yet. This module
 * reports `idCliente: null` instead of throwing, so each endpoint decides what
 * its own contract says - `requireClienteActual` is the strict variant for
 * routes where the profile is mandatory.
 */
import { getUser } from "@/lib/auth/get-user";
import { ApiError } from "@/lib/errors/api-error";
import { ClienteRepository } from "@/cliente/infrastructure/persistence/cliente.repository";
import { nombreCompletoPersona } from "@/lib/validations/reglas";
import type { UserRole } from "@/types/api";

/** The authenticated caller plus, when applicable, its linked customer row. */
export type ClienteAutenticado = {
  /** Supabase auth user UUID (the JWT subject). */
  userId: string;
  email: string | null;
  role: UserRole | null;
  /** `cliente.id` linked through `auth_uid`; `null` when there is no row. */
  idCliente: number | null;
  /** Display name computed from the linked row's atomic fields; `null` with no row. */
  nombreCliente: string | null;
};

const clientes = new ClienteRepository();

/**
 * Resolves the authenticated caller and its linked customer row.
 *
 * Lookup rules:
 *   - role ADMIN        -> never looks up a row: admins are operators, not
 *     customers, and must not accidentally act on a customer's row.
 *   - role CLIENTE      -> looks up `cliente.auth_uid = userId`.
 *   - role missing/null -> treated like ADMIN above (`idCliente: null`).
 *
 * @throws {ApiError} 401 when the request has no valid token (from `getUser`).
 *                    A missing customer row does NOT throw here.
 */
export async function getClienteAutenticado(request: Request): Promise<ClienteAutenticado> {
  const user = await getUser(request);

  const base = { userId: user.userId, email: user.email, role: user.role };

  if (user.role !== "CLIENTE") {
    return { ...base, idCliente: null, nombreCliente: null };
  }

  const fila = await clientes.obtenerPorAuthUid(user.userId);
  const nombreCliente = fila === null ? null : nombreCompletoPersona(fila.nombres ?? "", fila.apellidos ?? "");

  return {
    ...base,
    idCliente: fila?.id ?? null,
    nombreCliente,
  };
}

/**
 * Strict variant: the caller must be a CLIENTE *with* a linked customer row.
 *
 * Both failures collapse into a single 401 on purpose: a 403/404 here would
 * tell a caller whether some other account owns a row, and "your account has
 * no profile yet" is better reported by the endpoint that can act on it
 * (`PATCH /api/clientes/me` answers 404 with instructions to register again).
 *
 * @throws {ApiError} 401 when the role is not CLIENTE or no row is linked.
 */
export async function requireClienteActual(request: Request): Promise<ClienteAutenticado> {
  const cliente = await getClienteAutenticado(request);

  if (cliente.role !== "CLIENTE" || cliente.idCliente === null) {
    throw ApiError.unauthorized("Debe iniciar sesión como cliente");
  }

  return cliente;
}

/**
 * Numeric id of the caller's customer row: {@link requireClienteActual} minus
 * the nullable field.
 *
 * WHY THIS THIRD VARIANT EXISTS
 * Every self-service endpoint (`/api/mis-vehiculos`, `/api/mis-citas`,
 * `/api/comentarios`) needs exactly the same two lines - "authenticate as a
 * CLIENTE, then give me the row id" - and each one that wrote them locally was
 * one more copy of a null check that could be dropped (which is the same
 * argument this file opens with). Returning `number` also keeps the id honest:
 * a handler cannot pass `number | null` into a service that documents "the
 * customer row, resolved from the JWT".
 *
 * @throws {ApiError} 401 when the caller is not a CLIENTE or has no linked row.
 *   The two cases stay collapsed into one 401 for the reason spelled out on
 *   {@link requireClienteActual}.
 */
export async function requireClienteId(request: Request): Promise<number> {
  const cliente = await requireClienteActual(request);

  if (cliente.idCliente === null) {
    // Unreachable: `requireClienteActual` just rejected a missing row. Kept so
    // the narrowing is explicit instead of an `as number` cast.
    throw ApiError.unauthorized("Debe iniciar sesión como cliente");
  }

  return cliente.idCliente;
}
