/**
 * Appointment read adapter for blocked-range conflict checks. Every call
 * delegates to the injected repository: no SQL, no RLS and no credentials live
 * here, and the delegate keeps the contract testable.
 */
import type { CitaConVehiculoOpcional } from "@/domain/read-models";
import type { LecturaCitasPort } from "@/horario-bloqueado/domain/ports/horario-bloqueado";

export class SupabaseCitasParaBloqueo implements LecturaCitasPort {
  constructor(private readonly delegate: LecturaCitasPort) {}

  listarActivasEnRangoConVehiculo(
    fecha: string,
    inicio: string,
    fin: string
  ): Promise<CitaConVehiculoOpcional[]> {
    return this.delegate.listarActivasEnRangoConVehiculo(fecha, inicio, fin);
  }
}
