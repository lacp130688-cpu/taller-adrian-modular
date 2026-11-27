/**
 * Authentication and account contracts consumed by the HTTP layer.
 *
 * Every signature mirrors the concrete module it wraps (`getUser`,
 * `crearCuentaConCliente`, the linked-customer insert and the admin `signOut`),
 * so a `satisfies` check on the adapter detects drift without a coercion. The
 * domain owns its own small result types: it must not import Supabase, Next or
 * the application, infrastructure or interfaces layers.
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

/** Exact payload written to the `cliente` row linked to a new auth user. */
export interface DatosClienteVinculado {
  nombres: string | null;
  apellidos: string | null;
  telefono: string;
  email: string;
  auth_uid: string;
}

/**
 * Raw insert outcome. The error is generic because the domain must not know
 * the driver's error class; the adapter binds it concretely and passes the
 * original value through for `handleApiError` to map.
 */
export interface ResultadoInsercionCliente<TError = unknown> {
  data: { id: number } | null;
  error: TError | null;
}

/** Insert of the customer row that carries `auth_uid` during sign-up. */
export interface ClienteVinculadoPort<TError = unknown> {
  insertar(datos: DatosClienteVinculado): Promise<ResultadoInsercionCliente<TError>>;
}

/** Bearer-token verification, delegated to the auth infrastructure adapter. */
export interface AutenticacionPort {
  verificar(request: Request): Promise<PrincipalAutenticado>;
}

/** Compensated account creation, implemented by the auth infrastructure adapter. */
export interface GestionCuentasPort {
  crearCuenta(datos: DatosCuentaPort): Promise<CuentaCreadaPort>;
}

/** Session revocation, delegated to the Supabase admin client. */
export interface RevocacionSesionesPort {
  revocar(token: string, scope?: "others"): Promise<ResultadoRevocacion>;
}

export interface ErrorAutenticacionAnon {
  status?: number;
  code?: string;
  message: string;
}

export interface SesionInicio {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_at?: number;
  expires_in: number;
  user: {
    id: string;
    email?: string;
    app_metadata?: Record<string, unknown>;
  };
}

export interface ResultadoInicioSesion {
  data: { session: SesionInicio | null };
  error: ErrorAutenticacionAnon | null;
}

export interface ResultadoRecuperacion {
  error: Pick<ErrorAutenticacionAnon, "message"> | null;
}

export interface AutenticacionAnonPort {
  iniciarSesion(email: string, password: string): Promise<ResultadoInicioSesion>;
  solicitarRecuperacion(email: string, redirectTo: string): Promise<ResultadoRecuperacion>;
}
