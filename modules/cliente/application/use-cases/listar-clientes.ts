/**
 * Customer listing use case.
 *
 * Deliberately thin: it forwards the pagination window and search term to the
 * port. Ordering, filtering and Spanish messages stay in the concrete
 * repository and in `ClienteService`, so the HTTP contract does not move.
 */
import type {
  ClienteFila,
  Paginado,
  RangoPaginado,
} from "@/cliente/domain/entities/cliente";
import type { ClientePort } from "@/cliente/domain/ports/cliente";

export class ListarClientes {
  constructor(private readonly clientes: ClientePort) {}

  execute(rango?: RangoPaginado, buscar?: string): Promise<Paginado<ClienteFila>> {
    return this.clientes.listar(rango, buscar);
  }
}
