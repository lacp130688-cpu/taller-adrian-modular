/**
 * Vehicle adapter. Every call delegates to the concrete Supabase repository:
 * no SQL, no RLS and no credentials live here. The injectable delegate keeps the
 * contract testable and lets a double and an adapter be compared with the same
 * input.
 */
import type {
  Paginado,
  RangoPaginado,
  VehiculoFila,
  VehiculoInsert,
  VehiculoUpdate,
} from "@/vehiculo/domain/entities/vehiculo";
import type { VehiculoRepositoryPort } from "@/vehiculo/domain/ports/vehiculo";
import { VehiculoRepository, type VehiculoConHistorial } from "@/vehiculo/infrastructure/persistence/vehiculo.repository";

type Puerto = VehiculoRepositoryPort<Omit<VehiculoConHistorial, "vehiculo">>;

export class SupabaseVehiculoRepository implements Puerto {
  constructor(private readonly delegate: Puerto = new VehiculoRepository()) {}

  listar(rango?: RangoPaginado, buscar?: string): Promise<Paginado<VehiculoFila>> {
    return this.delegate.listar(rango, buscar);
  }

  listarPorCliente(idCliente: number, rango: RangoPaginado): Promise<Paginado<VehiculoFila>> {
    return this.delegate.listarPorCliente(idCliente, rango);
  }

  obtenerPorId(id: number): Promise<VehiculoFila | null> {
    return this.delegate.obtenerPorId(id);
  }

  obtenerPorPlaca(placa: string, idExcluido?: number): Promise<VehiculoFila | null> {
    return this.delegate.obtenerPorPlaca(placa, idExcluido);
  }

  obtenerPorCliente(idCliente: number): Promise<VehiculoFila[]> {
    return this.delegate.obtenerPorCliente(idCliente);
  }

  crear(data: VehiculoInsert): Promise<VehiculoFila> {
    return this.delegate.crear(data);
  }

  actualizar(id: number, data: VehiculoUpdate): Promise<VehiculoFila | null> {
    return this.delegate.actualizar(id, data);
  }

  eliminar(id: number): Promise<boolean> {
    return this.delegate.eliminar(id);
  }

  obtenerConHistorial(
    id: number
  ): Promise<({ vehiculo: VehiculoFila } & Omit<VehiculoConHistorial, "vehiculo">) | null> {
    return this.delegate.obtenerConHistorial(id);
  }
}
