/** Review contracts consumed by the service; signatures mirror `ComentarioRepository`. */
import type { ClienteFila } from "@/cliente/domain/entities/cliente";
import type { ComentarioFila, ComentarioInsert, ComentarioRow, FiltroComentarios, Paginado } from "@/comentario/domain/entities/comentario";
/** Customer names needed to render public review author labels. */
export interface LecturaClientesPort {
  obtenerPorId(id: number): Promise<Pick<ClienteFila, "nombres" | "apellidos"> | null>;
}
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
