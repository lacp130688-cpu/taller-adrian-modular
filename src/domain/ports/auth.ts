/**
 * Authentication and account contracts consumed by the HTTP layer.
 *
 * Every signature mirrors the concrete module it wraps (`getUser`,
 * `crearCuentaConCliente` and the admin `signOut`), so a `satisfies` check on
 * the adapter detects drift without a coercion. The domain owns its own small
 * result types: it must not import Supabase, Next or the legacy `Core/*` tree.
 */
import type { UserRole } from "@/types/api";

/** The verified principal reduced to what the API actually consumes. */
export interface PrincipalAutenticado {
  userId: string;
  email: string | null;
  role: UserRole | null;
}

/** Everything needed to create an auth user plus its linked customer row. */
export interface DatosCuentaPort {
  email: string;
  password: string;
  /** Full display name (legacy input, split by the caller; never persisted). */
  nombre?: string;
  nombres?: string;
  apellidos?: string;
  telefono: string;
  role: UserRole;
}

/** The new auth user id and the id of the `cliente` row linked to it. */
export interface CuentaCreadaPort {
  id: string;
  id_cliente: number;
}

/** Narrowed Supabase auth error: code, status and message, nothing else. */
export interface ErrorRevocacion {
  status?: number;
  code?: string;
  message: string;
}

/** Result of a revocation; a rejected token is reported as an error value. */
export interface ResultadoRevocacion {
  error: ErrorRevocacion | null;
}

/** Bearer-token verification, delegated to `Core/auth/get-user`. */
export interface AutenticacionPort {
  verificar(request: Request): Promise<PrincipalAutenticado>;
}

/** Compensated account creation, delegated to `app/api/_lib/crear-cuenta`. */
export interface GestionCuentasPort {
  crearCuenta(datos: DatosCuentaPort): Promise<CuentaCreadaPort>;
}

/** Session revocation, delegated to the Supabase admin client. */
export interface RevocacionSesionesPort {
  revocar(token: string, scope?: "others"): Promise<ResultadoRevocacion>;
}
