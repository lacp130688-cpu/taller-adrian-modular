/**
 * Business rules for `comentario`.
 *
 * THE WORKSHOP RULE THIS SERVICE EXISTS FOR
 * "Para hacer un comentario, si o si el cliente deberá tener un mínimo de 2
 * citas previas ya hechas." A review is therefore never just an insert: the
 * gate is checked here, on every call, with the count coming from
 * `ComentarioRepositoryPort.contarCitasAtendidasPorCliente`.
 *
 * WHERE THE GATE LIVES AND WHY IT IS NOT IN THE DATABASE
 * The migration deliberately leaves the rule out of the DDL (see the comment
 * above `CREATE TABLE comentario`): encoding it in a trigger would force the
 * appointment-state machine into SQL and make the table unusable under any
 * other rule. One service, one check, one Spanish message.
 *
 * The gate is a 403 and not a 400: the caller is authenticated and their
 * request was well formed, they simply do not qualify yet. The detail line tells
 * them exactly what is missing.
 */
import { LeerComentarios, ModerarComentario, PublicarComentario } from "@/comentario/application/use-cases/publicar-comentario";
import type { ComentarioFila, Paginado } from "@/comentario/domain/entities/comentario";
import type { ComentarioRepositoryPort, LecturaClientesPort } from "@/comentario/domain/ports/comentario";
import { SupabaseClienteRepository } from "@/cliente/infrastructure/repositories/supabase-cliente.repository";
import { SupabaseComentarioRepository } from "@/comentario/infrastructure/repositories/supabase-comentario.adapter";
import { ApiError } from "@/infrastructure/core/errors/api-error";
import type { PaginationParams } from "@/infrastructure/helpers/utils/pagination";
import { ComentarioCreateSchema, type ComentarioCreateInput } from "@/infrastructure/helpers/validations";
import { nombreCompletoPersona } from "@/infrastructure/helpers/validations/reglas";

/**
 * Minimum attended appointments a customer needs before they may review the
 * workshop. The workshop's own rule; the number lives here, not inline in the
 * comparison, so the message and the check can never drift apart.
 */
export const CITAS_ATENDIDAS_MINIMAS = 2;

/**
 * The public projection of a review.
 *
 * Deliberately narrower than {@link ComentarioFila}: `id_cliente` is dropped so
 * the wire shape cannot leak which account wrote which review, no matter which
 * method produced it.
 */
export interface ComentarioPublico {
  id: number;
  calificacion: number;
  comentario: string;
  /** Author's display name computed from atomic fields; `null` with no row. */
  nombre_cliente: string | null;
  created_at: string;
}

/** Narrows a stored row to the shape the public endpoints are allowed to send. */
function aPublico(fila: ComentarioFila): ComentarioPublico {
  return {
    id: fila.id,
    calificacion: fila.calificacion,
    comentario: fila.comentario,
    nombre_cliente: fila.nombre_cliente,
    created_at: fila.created_at,
  };
}

export class ComentarioService {
  private readonly clientes: LecturaClientesPort;
  private readonly publicar: PublicarComentario;
  private readonly leer: LeerComentarios;
  private readonly moderar: ModerarComentario;

  constructor(
    comentarios: ComentarioRepositoryPort = new SupabaseComentarioRepository(),
    clientes: LecturaClientesPort = new SupabaseClienteRepository()
  ) {
    this.clientes = clientes;
    this.publicar = new PublicarComentario(comentarios, comentarios);
    this.leer = new LeerComentarios(comentarios);
    this.moderar = new ModerarComentario(comentarios);
  }

  /**
   * Page of published reviews, newest first - the testimonials section.
   *
   * PUBLIC: no authentication is involved, so nothing here may depend on a
   * caller. `aPublico` is what keeps `id_cliente` off that public surface.
   */
  async listarPublicos(paginacion: PaginationParams): Promise<Paginado<ComentarioPublico>> {
    const pagina = await this.leer.listar({ from: paginacion.from, to: paginacion.to });

    return { data: pagina.data.map(aPublico), total: pagina.total };
  }

  /**
   * Publishes a review on behalf of a customer.
   *
   * Order matters: the schema is validated FIRST so a malformed body is a 400
   * regardless of the caller's history, and only then is the workshop gate
   * evaluated - otherwise a client with 0 appointments would learn nothing about
   * why their request failed when the body was also wrong.
   *
   * @param idCliente The customer row, resolved from the JWT by
   *   `requireClienteActual`. Never read from the body.
   * @throws {ApiError} 400 on schema violation, 403 when the customer has fewer
   *   than {@link CITAS_ATENDIDAS_MINIMAS} appointments in state `ATENDIDA`.
   */
  async crear(idCliente: number, input: unknown): Promise<ComentarioPublico> {
    const data: ComentarioCreateInput = ComentarioCreateSchema.parse(input);

    const citasAtendidas = await this.publicar.contarCitasAtendidas(idCliente);

    if (citasAtendidas < CITAS_ATENDIDAS_MINIMAS) {
      throw ApiError.forbidden("No puedes comentar todavía", [
        "Para dejar un comentario necesitas al menos 2 citas atendidas en el taller.",
      ]);
    }

    const fila = await this.publicar.insertar({
      id_cliente: idCliente,
      calificacion: data.calificacion,
      comentario: data.comentario,
    });

    // The name is resolved separately so the returned row can carry the public
    // projection in one round trip instead of forcing a follow-up GET.
    const cliente = await this.clientes.obtenerPorId(idCliente);

    return aPublico({
      ...fila,
      nombre_cliente: cliente === null ? null : nombreCompletoPersona(cliente.nombres ?? "", cliente.apellidos ?? ""),
    });
  }

  /**
   * One review by id.
   *
   * @throws {ApiError} 404 when the review does not exist.
   */
  async obtener(id: number): Promise<ComentarioFila> {
    const fila = await this.leer.obtener(id);

    if (fila === null) {
      throw ApiError.notFound("Comentario no encontrado", [
        `No existe un comentario con el id ${id}.`,
      ]);
    }

    const cliente = await this.clientes.obtenerPorId(fila.id_cliente);

    return {
      ...fila,
      nombre_cliente: cliente === null ? null : nombreCompletoPersona(cliente.nombres ?? "", cliente.apellidos ?? ""),
    };
  }

  /**
   * Deletes a review. HARD delete.
   *
   * Callers: `DELETE /api/comentarios/[id]`, ADMIN only - moderation is
   * removal, not editing (there is no update flow, see
   * `lib/validations/comentario.validation.ts`). The `ON DELETE CASCADE` on
   * `comentario.id_cliente` means deleting a customer also removes its reviews,
   * which is the intended behaviour for a de-registered account.
   *
   * @throws {ApiError} 404 when the review does not exist.
   */
  async eliminar(id: number): Promise<void> {
    await this.obtener(id);

    const eliminado = await this.moderar.eliminar(id);

    if (!eliminado) {
      throw ApiError.notFound("Comentario no encontrado", [
        `No existe un comentario con el id ${id}.`,
      ]);
    }
  }
}
