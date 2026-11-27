/** Thin agenda, alert and confirmation reads; all rules stay in `CitaService`. */
import type { CitaFila, FiltroCitas, Paginado } from "@/cita/domain/entities/cita";
import type { CitaRepositoryPort } from "@/cita/domain/ports/cita";

export class CancelarCitasVencidas { constructor(private readonly citas: CitaRepositoryPort) {}
  ejecutar(fecha: string, hora: string): Promise<CitaFila[]> { return this.citas.cancelarVencidas(fecha, hora); }
}
export class ConsultarAgenda { constructor(private readonly citas: CitaRepositoryPort) {}
  listar(filtro?: FiltroCitas): Promise<Paginado<CitaFila>> { return this.citas.listar(filtro); }
}
export class ConsultarAlertas { constructor(private readonly citas: CitaRepositoryPort) {}
  programadas(): Promise<CitaFila[]> { return this.citas.listarProgramadas(); }
}
export class ConfirmarCita { constructor(private readonly citas: CitaRepositoryPort) {}
  ejecutar(id: number): Promise<CitaFila | null> { return this.citas.confirmar(id); }
}
