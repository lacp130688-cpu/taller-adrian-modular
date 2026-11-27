/**
 * Auth adapters.
 *
 * Each adapter delegates to the existing concrete implementation: no SQL, no
 * RLS, no credentials and no change to the Supabase Auth flow. The injectable
 * delegate keeps the contract testable and lets a double and an adapter be
 * compared with identical inputs.
 */
import { crearCuentaConCliente } from "@/auth/infrastructure/repositories/crear-cuenta-con-cliente";
import type {
  AutenticacionAnonPort,
  AutenticacionPort,
  CuentaCreadaPort,
  DatosCuentaPort,
  ErrorRevocacion,
  GestionCuentasPort,
  ResultadoRevocacion,
  RevocacionSesionesPort,
} from "@/auth/domain/ports/auth";
import { getUser } from "@/lib/auth/get-user";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getSupabaseAnon } from "@/lib/supabase/server";

const autenticacionSupabase: AutenticacionPort = {
  verificar: (request) => getUser(request),
};

const gestionCuentasSupabase: GestionCuentasPort = {
  crearCuenta: (datos: DatosCuentaPort): Promise<CuentaCreadaPort> =>
    crearCuentaConCliente(datos),
};

/** Maps only the fields the HTTP layer inspects after a `signOut`. */
async function revocarEnSupabase(
  token: string,
  scope?: "others"
): Promise<ResultadoRevocacion> {
  const { error } =
    scope === undefined
      ? await getSupabaseAdmin().auth.admin.signOut(token)
      : await getSupabaseAdmin().auth.admin.signOut(token, scope);

  const mapped: ErrorRevocacion | null =
    error === null
      ? null
      : {
          status: error.status ?? undefined,
          code: error.code ?? undefined,
          message: error.message,
        };

  return { error: mapped };
}

const revocacionSupabase: RevocacionSesionesPort = {
  revocar: (token, scope) => revocarEnSupabase(token, scope),
};

const autenticacionAnonSupabase: AutenticacionAnonPort = {
  iniciarSesion: (email, password) =>
    getSupabaseAnon().auth.signInWithPassword({ email, password }),
  solicitarRecuperacion: (email, redirectTo) =>
    getSupabaseAnon().auth.resetPasswordForEmail(email, { redirectTo }),
};

export class SupabaseAutenticacionAdapter implements AutenticacionPort {
  constructor(private readonly delegate: AutenticacionPort = autenticacionSupabase) {}

  verificar(request: Request) {
    return this.delegate.verificar(request);
  }
}

export class SupabaseGestionCuentasAdapter implements GestionCuentasPort {
  constructor(private readonly delegate: GestionCuentasPort = gestionCuentasSupabase) {}

  crearCuenta(datos: DatosCuentaPort) {
    return this.delegate.crearCuenta(datos);
  }
}

export class SupabaseRevocacionSesionesAdapter implements RevocacionSesionesPort {
  constructor(private readonly delegate: RevocacionSesionesPort = revocacionSupabase) {}

  revocar(token: string, scope?: "others") {
    return scope === undefined
      ? this.delegate.revocar(token)
      : this.delegate.revocar(token, scope);
  }
}

export class SupabaseAutenticacionAnonAdapter implements AutenticacionAnonPort {
  constructor(private readonly delegate: AutenticacionAnonPort = autenticacionAnonSupabase) {}

  iniciarSesion(email: string, password: string) {
    return this.delegate.iniciarSesion(email, password);
  }

  solicitarRecuperacion(email: string, redirectTo: string) {
    return this.delegate.solicitarRecuperacion(email, redirectTo);
  }
}
