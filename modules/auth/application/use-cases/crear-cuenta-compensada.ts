/**
 * Compensated account creation use case.
 *
 * Deliberately thin: the two-phase write and its compensating delete stay in
 * `modules/auth/infrastructure/repositories/crear-cuenta-con-cliente.ts`. This
 * use case only forwards the payload through the port, so the HTTP layer never
 * depends on the Supabase admin client and the public response contract cannot
 * drift. The compensation belongs at the adapter boundary: it coordinates two
 * external systems with no shared transaction and reacts to provider-specific
 * errors, so it is not an application-layer business rule.
 */
import type {
  CuentaCreadaPort,
  DatosCuentaPort,
  GestionCuentasPort,
} from "@/auth/domain/ports/auth";

export class CrearCuentaCompensada {
  constructor(private readonly cuentas: GestionCuentasPort) {}

  execute(datos: DatosCuentaPort): Promise<CuentaCreadaPort> {
    return this.cuentas.crearCuenta(datos);
  }
}
