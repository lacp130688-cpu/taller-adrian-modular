/**
 * Customer adapter.
 *
 * Delegates every call to the concrete Supabase repository: no SQL, no RLS and
 * no credentials live here. The injectable delegate keeps the port testable and
 * lets the double and the adapter be compared with identical inputs.
 */
import type {
  ClienteFila,
  ClienteInsert,
  ClienteUpdate,
  Paginado,
  RangoPaginado,
} from "@/cliente/domain/entities/cliente";
import type { ClientePort } from "@/cliente/domain/ports/cliente";
import { ClienteRepository, type ClienteConHistorial } from "@/cliente/infrastructure/persistence/cliente.repository";

type ClientePuerto = ClientePort<Omit<ClienteConHistorial, "cliente">>;

export class SupabaseClienteRepository implements ClientePuerto {
  constructor(private readonly delegate: ClientePuerto = new ClienteRepository()) {}

  listar(rango?: RangoPaginado, buscar?: string): Promise<Paginado<ClienteFila>> {
    return this.delegate.listar(rango, buscar);
  }

  obtenerPorId(id: number): Promise<ClienteFila | null> {
    return this.delegate.obtenerPorId(id);
  }

  obtenerPorEmail(email: string): Promise<ClienteFila | null> {
    return this.delegate.obtenerPorEmail(email);
  }

  buscarPorLocalParteEmail(localParte: string): Promise<ClienteFila[]> {
    return this.delegate.buscarPorLocalParteEmail(localParte);
  }

  buscarPorTelefono(telefono: string): Promise<ClienteFila[]> {
    return this.delegate.buscarPorTelefono(telefono);
  }

  buscarPorTokensNombre(tokens: string[]): Promise<ClienteFila[]> {
    return this.delegate.buscarPorTokensNombre(tokens);
  }

  crear(data: ClienteInsert): Promise<ClienteFila> {
    return this.delegate.crear(data);
  }

  actualizar(id: number, data: ClienteUpdate): Promise<ClienteFila | null> {
    return this.delegate.actualizar(id, data);
  }

  eliminar(id: number): Promise<boolean> {
    return this.delegate.eliminar(id);
  }

  obtenerConHistorial(id: number): Promise<({ cliente: ClienteFila } & Omit<ClienteConHistorial, "cliente">) | null> {
    return this.delegate.obtenerConHistorial(id);
  }
}
