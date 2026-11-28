/** Delegating adapters: no SQL, RLS, credentials or foreign use case lives here. */
import type { CitaConVehiculo, CitaConVehiculoOpcional, CitaFila, CitaInsert, CitaUpdate, CitaEstado, FiltroCitas, OrdenServicioFila, OrdenServicioInsert, Paginado } from "@/cita/domain/entities/cita";
import type { VehiculoFila } from "@/vehiculo/domain/entities/vehiculo";
import type { CitaRepositoryPort, LecturaBloqueosPort, LecturaServiciosPort, LecturaVehiculosPort, OrdenServicioPort } from "@/cita/domain/ports/cita";
import { CitaRepository } from "@/cita/infrastructure/persistence/cita.repository";
import { HorarioBloqueadoRepository } from "@/horario-bloqueado/infrastructure/persistence/horario-bloqueado.repository";
import { ServicioRepository } from "@/servicio/infrastructure/persistence/servicio.repository";
import { VehiculoRepository } from "@/vehiculo/infrastructure/persistence/vehiculo.repository";

export class SupabaseCitaRepository implements CitaRepositoryPort { constructor(private readonly delegate: CitaRepositoryPort = new CitaRepository()) {}
  listar(filtro?: FiltroCitas): Promise<Paginado<CitaFila>> { return this.delegate.listar(filtro); }
  cancelarVencidas(fecha: string, hora: string): Promise<CitaFila[]> { return this.delegate.cancelarVencidas(fecha, hora); }
  obtenerPorId(id: number): Promise<CitaFila | null> { return this.delegate.obtenerPorId(id); }
  crear(data: CitaInsert): Promise<CitaFila> { return this.delegate.crear(data); }
  actualizar(id: number, data: CitaUpdate): Promise<CitaFila | null> { return this.delegate.actualizar(id, data); }
  cambiarEstado(id: number, estado: CitaEstado): Promise<CitaFila | null> { return this.delegate.cambiarEstado(id, estado); }
  confirmar(id: number): Promise<CitaFila | null> { return this.delegate.confirmar(id); }
  eliminar(id: number): Promise<boolean> { return this.delegate.eliminar(id); }
  contar(estado?: CitaEstado): Promise<number> { return this.delegate.contar(estado); }
  listarProgramadas(): Promise<CitaFila[]> { return this.delegate.listarProgramadas(); }
  contarHasta(id: number): Promise<number> { return this.delegate.contarHasta(id); }
  listarActivasEnRango(fecha: string, inicio: string, fin: string, excluir?: number): Promise<CitaFila[]> { return this.delegate.listarActivasEnRango(fecha, inicio, fin, excluir); }
  listarActivasEnRangoConVehiculo(fecha: string, inicio: string, fin: string): Promise<CitaConVehiculoOpcional[]> { return this.delegate.listarActivasEnRangoConVehiculo(fecha, inicio, fin); }
  obtenerConVehiculo(id: number): Promise<CitaConVehiculo | null> { return this.delegate.obtenerConVehiculo(id); }
}
export class SupabaseVehiculosParaCita implements LecturaVehiculosPort { constructor(private readonly delegate: LecturaVehiculosPort = new VehiculoRepository()) {}
  obtenerPorId(id: number): Promise<VehiculoFila | null> { return this.delegate.obtenerPorId(id); }
  obtenerPorCliente(idCliente: number): Promise<VehiculoFila[]> { return this.delegate.obtenerPorCliente(idCliente); }
  idsPorPlacaParcial(buscar: string): Promise<number[]> { return this.delegate.idsPorPlacaParcial(buscar); }
}
export class SupabaseServiciosParaCita implements OrdenServicioPort, LecturaServiciosPort { constructor(private readonly delegate: OrdenServicioPort = new ServicioRepository()) {}
  listarTiemposPorCitas(idsCita: number[]): Promise<Map<number, number>> { return this.delegate.listarTiemposPorCitas(idsCita); }
  obtenerPorCita(idCita: number): Promise<OrdenServicioFila | null> { return this.delegate.obtenerPorCita(idCita); }
  crear(data: OrdenServicioInsert): Promise<OrdenServicioFila> { return this.delegate.crear(data); }
}
export class SupabaseBloqueosParaCita implements LecturaBloqueosPort { constructor(private readonly delegate: LecturaBloqueosPort = new HorarioBloqueadoRepository()) {}
  listarPorFecha(fecha: string) { return this.delegate.listarPorFecha(fecha); }
  tieneBloqueoEn(fecha: string, inicio: string, fin: string): Promise<boolean> { return this.delegate.tieneBloqueoEn(fecha, inicio, fin); }
}
