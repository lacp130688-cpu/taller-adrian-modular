/**
 * Vehicle and photo contracts consumed by the service and its adapters.
 *
 * Signatures mirror the concrete repository and storage classes so `satisfies`
 * detects drift without any coercion. The history remainder is generic: the
 * domain declares no rows from other tables while the service keeps its type.
 */
import type { ClienteFila } from "@/cliente/domain/entities/cliente";
import type {
  Paginado,
  RangoPaginado,
  SubidaFoto,
  VehiculoFila,
  VehiculoInsert,
  VehiculoUpdate,
} from "@/vehiculo/domain/entities/vehiculo";

/** Read-only customer view used to validate vehicle ownership references. */
export interface LecturaClientesPort {
  obtenerPorId(id: number): Promise<ClienteFila | null>;
}

export interface VehiculoRepositoryPort<THistorialResto = unknown> {
  listar(rango?: RangoPaginado, buscar?: string): Promise<Paginado<VehiculoFila>>;
  listarPorCliente(idCliente: number, rango: RangoPaginado): Promise<Paginado<VehiculoFila>>;
  obtenerPorId(id: number): Promise<VehiculoFila | null>;
  obtenerPorPlaca(placa: string, idExcluido?: number): Promise<VehiculoFila | null>;
  obtenerPorCliente(idCliente: number): Promise<VehiculoFila[]>;
  crear(data: VehiculoInsert): Promise<VehiculoFila>;
  actualizar(id: number, data: VehiculoUpdate): Promise<VehiculoFila | null>;
  eliminar(id: number): Promise<boolean>;
  obtenerConHistorial(id: number): Promise<({ vehiculo: VehiculoFila } & THistorialResto) | null>;
}

/** Supabase Storage boundary for vehicle photos. No SQL and no credentials. */
export interface AlmacenamientoFotosPort {
  subirFotoVehiculo(vehiculoId: number, buffer: Buffer, contentType: string): Promise<SubidaFoto>;
  eliminarFoto(path: string): Promise<void>;
  obtenerFotoPublica(path: string): Promise<Buffer>;
}
