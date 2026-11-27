/** Thin search and per-customer read: rules and messages stay in the service. */
import type {
  Paginado,
  RangoPaginado,
  VehiculoFila,
} from "@/vehiculo/domain/entities/vehiculo";
import type { VehiculoRepositoryPort } from "@/vehiculo/domain/ports/vehiculo";

export class BuscarVehiculos {
  constructor(private readonly vehiculos: VehiculoRepositoryPort) {}

  execute(rango?: RangoPaginado, buscar?: string): Promise<Paginado<VehiculoFila>> {
    return this.vehiculos.listar(rango, buscar);
  }

  porCliente(idCliente: number, rango: RangoPaginado): Promise<Paginado<VehiculoFila>> {
    return this.vehiculos.listarPorCliente(idCliente, rango);
  }
}
