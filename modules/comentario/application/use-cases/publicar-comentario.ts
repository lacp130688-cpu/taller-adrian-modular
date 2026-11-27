/** Thin review operations; workshop and authorization rules stay in `ComentarioService`. */
import type { ComentarioFila, ComentarioInsert, ComentarioRow, Paginado, RangoPaginado } from "@/comentario/domain/entities/comentario";
import type { ComentarioRepositoryPort, LecturaCitasAtendidasPort } from "@/comentario/domain/ports/comentario";
export class PublicarComentario {
  constructor(private readonly comentarios: ComentarioRepositoryPort, private readonly citas: LecturaCitasAtendidasPort) {}
  contarCitasAtendidas(idCliente: number): Promise<number> { return this.citas.contarCitasAtendidasPorCliente(idCliente); }
  insertar(data: ComentarioInsert): Promise<ComentarioRow> { return this.comentarios.crear(data); }
}
export class LeerComentarios {
  constructor(private readonly comentarios: ComentarioRepositoryPort) {}
  listar(rango: RangoPaginado): Promise<Paginado<ComentarioFila>> { return this.comentarios.listarPublicos({ rango }); }
  obtener(id: number): Promise<ComentarioRow | null> { return this.comentarios.obtenerPorId(id); }
}
export class ModerarComentario {
  constructor(private readonly comentarios: ComentarioRepositoryPort) {}
  eliminar(id: number): Promise<boolean> { return this.comentarios.eliminar(id); }
}
