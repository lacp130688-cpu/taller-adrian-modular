/** Delegating review adapter: no SQL, RLS, credentials or foreign use case. */
import type { ComentarioFila, ComentarioInsert, ComentarioRow, FiltroComentarios, Paginado } from "@/comentario/domain/entities/comentario";
import type { ComentarioRepositoryPort } from "@/comentario/domain/ports/comentario";
import { ComentarioRepository } from "@/comentario/infrastructure/persistence/comentario.repository";
export class SupabaseComentarioRepository implements ComentarioRepositoryPort {
  constructor(private readonly delegate: ComentarioRepositoryPort = new ComentarioRepository()) {}
  listarPublicos(filtro?: FiltroComentarios): Promise<Paginado<ComentarioFila>> { return this.delegate.listarPublicos(filtro); }
  contar(): Promise<number> { return this.delegate.contar(); }
  obtenerPorId(id: number): Promise<ComentarioRow | null> { return this.delegate.obtenerPorId(id); }
  crear(data: ComentarioInsert): Promise<ComentarioRow> { return this.delegate.crear(data); }
  eliminar(id: number): Promise<boolean> { return this.delegate.eliminar(id); }
  contarCitasAtendidasPorCliente(idCliente: number): Promise<number> { return this.delegate.contarCitasAtendidasPorCliente(idCliente); }
}
