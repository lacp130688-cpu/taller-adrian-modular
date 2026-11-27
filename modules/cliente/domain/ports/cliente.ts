/**
 * Customer repository contract consumed by the service and its adapters.
 *
 * Every signature mirrors `ClienteRepository`; a `satisfies` check on the
 * concrete adapter therefore detects drift without a coercion. The history
 * payload is generic so the domain does not have to redeclare rows from other
 * tables while the service keeps its existing public return type.
 */
import type {
  ClienteFila,
  ClienteInsert,
  ClienteUpdate,
  Paginado,
  RangoPaginado,
} from "@/cliente/domain/entities/cliente";

export interface ClientePort<THistorialResto = unknown> {
  listar(rango?: RangoPaginado, buscar?: string): Promise<Paginado<ClienteFila>>;
  obtenerPorId(id: number): Promise<ClienteFila | null>;
  obtenerPorEmail(email: string): Promise<ClienteFila | null>;
  buscarPorLocalParteEmail(localParte: string): Promise<ClienteFila[]>;
  buscarPorTelefono(telefono: string): Promise<ClienteFila[]>;
  buscarPorTokensNombre(tokens: string[]): Promise<ClienteFila[]>;
  crear(data: ClienteInsert): Promise<ClienteFila>;
  actualizar(id: number, data: ClienteUpdate): Promise<ClienteFila | null>;
  eliminar(id: number): Promise<boolean>;
  obtenerConHistorial(id: number): Promise<({ cliente: ClienteFila } & THistorialResto) | null>;
}
