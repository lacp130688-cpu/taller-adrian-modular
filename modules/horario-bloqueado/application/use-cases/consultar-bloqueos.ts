/** Thin read of blocked ranges: date, interval and reminder rules stay in services. */
import type { HorarioBloqueadoFila } from "@/horario-bloqueado/domain/entities/horario-bloqueado";
import type { LecturaBloqueosPort } from "@/horario-bloqueado/domain/ports/horario-bloqueado";

export class ConsultarBloqueos {
  constructor(private readonly bloqueos: LecturaBloqueosPort) {}

  porFecha(fecha: string): Promise<HorarioBloqueadoFila[]> {
    return this.bloqueos.listarPorFecha(fecha);
  }

  solapa(fecha: string, horaInicio: string, horaFin: string): Promise<boolean> {
    return this.bloqueos.tieneBloqueoEn(fecha, horaInicio, horaFin);
  }
}
