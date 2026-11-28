/** Structural work-order and consumption types, mirroring persisted rows. */
import type {
  OrdenServicioFila,
  OrdenServicioInsert,
  VehiculoFila,
  ConsumoFila,
  ConsumoConRepuestoFila,
} from "@/domain/read-models";
export type {
  OrdenServicioFila,
  OrdenServicioInsert,
  ConsumoFila,
  ConsumoConRepuestoFila,
} from "@/domain/read-models";
export type { Paginado, RangoPaginado } from "@/domain/api";
/** Derived lifecycle filter, kept in the domain so application never imports `Models`. */
export type FiltroEstadoServicio = "pendiente" | "atendida" | "concluida";
export type OrdenServicioUpdate = Partial<OrdenServicioInsert>;
export type ConsumoInsert = Partial<Pick<ConsumoFila, "id" | "created_at">> & Omit<ConsumoFila, "id" | "created_at">;
export type ConsumoUpdate = Partial<ConsumoInsert>;
export interface OrdenConDetalles { servicio: OrdenServicioFila; vehiculo: VehiculoFila; consumos: ConsumoConRepuestoFila[]; }