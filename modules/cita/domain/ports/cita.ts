/** Appointment contracts consumed by the service; signatures mirror `CitaRepository`. */
import type { CitaConVehiculo, CitaConVehiculoOpcional, CitaFila, CitaInsert, CitaUpdate, CitaEstado, FiltroCitas, OrdenServicioFila, OrdenServicioInsert, Paginado } from "@/cita/domain/entities/cita";
import type { HorarioBloqueadoFila } from "@/horario-bloqueado/domain/entities/horario-bloqueado";
import type { VehiculoFila } from "@/vehiculo/domain/entities/vehiculo";

/** Read-only blocked-range view used by appointment availability rules. */
export interface LecturaBloqueosPort {
  listarPorFecha(fecha: string): Promise<HorarioBloqueadoFila[]>;
  tieneBloqueoEn(fecha: string, horaInicio: string, horaFin: string): Promise<boolean>;
}

export interface CitaRepositoryPort {
  listar(filtro?: FiltroCitas): Promise<Paginado<CitaFila>>;
  cancelarVencidas(corteFecha: string, corteHora: string): Promise<CitaFila[]>;
  obtenerPorId(id: number): Promise<CitaFila | null>; crear(data: CitaInsert): Promise<CitaFila>;
  actualizar(id: number, data: CitaUpdate): Promise<CitaFila | null>;
  cambiarEstado(id: number, estado: CitaEstado): Promise<CitaFila | null>;
  confirmar(id: number): Promise<CitaFila | null>; eliminar(id: number): Promise<boolean>;
  contar(estado?: CitaEstado): Promise<number>; listarProgramadas(): Promise<CitaFila[]>;
  contarHasta(id: number): Promise<number>;
  listarActivasEnRango(fecha: string, inicio: string, fin: string, excluir?: number): Promise<CitaFila[]>;
  listarActivasEnRangoConVehiculo(fecha: string, inicio: string, fin: string): Promise<CitaConVehiculoOpcional[]>;
  obtenerConVehiculo(id: number): Promise<CitaConVehiculo | null>;
}

/** Read-only views: agenda rules consume data, never a foreign use case. */
export interface LecturaVehiculosPort {
  obtenerPorId(id: number): Promise<VehiculoFila | null>;
  obtenerPorCliente(idCliente: number): Promise<VehiculoFila[]>;
  idsPorPlacaParcial(buscar: string): Promise<number[]>;
}
export interface LecturaServiciosPort {
  listarTiemposPorCitas(idsCita: number[]): Promise<Map<number, number>>;
  obtenerPorCita(idCita: number): Promise<OrdenServicioFila | null>;
}
/** The work order an attended appointment creates; no `servicio` use case. */
export interface OrdenServicioPort extends LecturaServiciosPort {
  crear(data: OrdenServicioInsert): Promise<OrdenServicioFila>;
}
