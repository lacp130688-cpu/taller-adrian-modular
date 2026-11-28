/**
 * Blocked-range contracts consumed by the service and its adapters.
 *
 * Every signature mirrors `HorarioBloqueadoRepository`, so a `satisfies` check
 * on the adapter detects drift without a coercion. The overlap view is a
 * read-only subset: agenda rules depend on it, never on a foreign use case.
 */
import type { CitaConVehiculoOpcional } from "@/cita/domain/entities/cita";
import type {
  HorarioBloqueadoFila,
  HorarioBloqueadoInsert,
  HorarioBloqueadoUpdate,
  Paginado,
  RangoPaginado,
} from "@/horario-bloqueado/domain/entities/horario-bloqueado";

/** Read-only appointment view used to detect conflicts with blocked ranges. */
export interface LecturaCitasPort {
  listarActivasEnRangoConVehiculo(
    fecha: string,
    inicio: string,
    fin: string
  ): Promise<CitaConVehiculoOpcional[]>;
}

/** Optional PostgREST window, mirroring `FiltroHorarioBloqueado`. */
export interface FiltroBloqueos {
  rango?: RangoPaginado;
}

export interface HorarioBloqueadoRepositoryPort {
  listar(filtro?: FiltroBloqueos): Promise<Paginado<HorarioBloqueadoFila>>;
  listarPorFecha(fecha: string): Promise<HorarioBloqueadoFila[]>;
  obtenerPorId(id: number): Promise<HorarioBloqueadoFila | null>;
  crear(data: HorarioBloqueadoInsert): Promise<HorarioBloqueadoFila>;
  actualizar(id: number, data: HorarioBloqueadoUpdate): Promise<HorarioBloqueadoFila | null>;
  marcarRecordatorioAtendido(
    id: number,
    atendidoAt: string
  ): Promise<HorarioBloqueadoFila | null>;
  eliminar(id: number): Promise<boolean>;
  tieneBloqueoEn(fecha: string, horaInicio: string, horaFin: string): Promise<boolean>;
}

/** Read-only view of blocked ranges for availability and agenda rules. */
export interface LecturaBloqueosPort {
  listarPorFecha(fecha: string): Promise<HorarioBloqueadoFila[]>;
  tieneBloqueoEn(fecha: string, horaInicio: string, horaFin: string): Promise<boolean>;
}
