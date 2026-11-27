/**
 * Compensated account creation use case.
 *
 * Deliberately thin: the two-phase write and its compensating delete stay in
 * `modules/auth/infrastructure/repositories/crear-cuenta-con-cliente.ts`. This
 * use case only forwards the payload through the port, so the HTTP layer never
 * depends on the Supabase admin client and the public response contract cannot
 * drift.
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
