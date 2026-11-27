/** Review contracts consumed by the service; signatures mirror `ComentarioRepository`. */
import type { ComentarioFila, ComentarioInsert, ComentarioRow, FiltroComentarios, Paginado } from "@/comentario/domain/entities/comentario";
import type { ClientePort } from "@/cliente/domain/ports/cliente";
/** Customer names come from the existing customer port, not a new read view. */
export type LecturaClientesPort = Pick<ClientePort, "obtenerPorId">;
export interface ComentarioRepositoryPort {
  listarPublicos(filtro?: FiltroComentarios): Promise<Paginado<ComentarioFila>>;
  contar(): Promise<number>;
  obtenerPorId(id: number): Promise<ComentarioRow | null>;
  crear(data: ComentarioInsert): Promise<ComentarioRow>;
  eliminar(id: number): Promise<boolean>;
  contarCitasAtendidasPorCliente(idCliente: number): Promise<number>;
}
/** Only the attended-appointment count is visible to the publishing rule. */
export type LecturaCitasAtendidasPort = Pick<ComentarioRepositoryPort, "contarCitasAtendidasPorCliente">;
