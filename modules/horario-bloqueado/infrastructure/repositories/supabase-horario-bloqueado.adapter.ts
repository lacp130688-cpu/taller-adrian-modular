/**
 * Blocked-range adapter. Every call delegates to the concrete Supabase
 * repository: no SQL, no RLS and no credentials live here. The injectable
 * delegate keeps the contract testable and lets a double and an adapter be
 * compared with the same input.
 */
import type {
  HorarioBloqueadoFila,
  HorarioBloqueadoInsert,
  HorarioBloqueadoUpdate,
  Paginado,
} from "@/horario-bloqueado/domain/entities/horario-bloqueado";
import type {
  FiltroBloqueos,
  HorarioBloqueadoRepositoryPort,
  LecturaBloqueosPort,
} from "@/horario-bloqueado/domain/ports/horario-bloqueado";
import { HorarioBloqueadoRepository } from "@/horario-bloqueado/infrastructure/persistence/horario-bloqueado.repository";

export class SupabaseHorarioBloqueadoRepository
  implements HorarioBloqueadoRepositoryPort, LecturaBloqueosPort
{
  constructor(
    private readonly delegate: HorarioBloqueadoRepositoryPort = new HorarioBloqueadoRepository()
  ) {}

  listar(filtro?: FiltroBloqueos): Promise<Paginado<HorarioBloqueadoFila>> {
    return this.delegate.listar(filtro);
  }

  listarPorFecha(fecha: string): Promise<HorarioBloqueadoFila[]> {
    return this.delegate.listarPorFecha(fecha);
  }

  obtenerPorId(id: number): Promise<HorarioBloqueadoFila | null> {
    return this.delegate.obtenerPorId(id);
  }

  crear(data: HorarioBloqueadoInsert): Promise<HorarioBloqueadoFila> {
    return this.delegate.crear(data);
  }

  actualizar(id: number, data: HorarioBloqueadoUpdate): Promise<HorarioBloqueadoFila | null> {
    return this.delegate.actualizar(id, data);
  }

  marcarRecordatorioAtendido(
    id: number,
    atendidoAt: string
  ): Promise<HorarioBloqueadoFila | null> {
    return this.delegate.marcarRecordatorioAtendido(id, atendidoAt);
  }

  eliminar(id: number): Promise<boolean> {
    return this.delegate.eliminar(id);
  }

  tieneBloqueoEn(fecha: string, horaInicio: string, horaFin: string): Promise<boolean> {
    return this.delegate.tieneBloqueoEn(fecha, horaInicio, horaFin);
  }
}
