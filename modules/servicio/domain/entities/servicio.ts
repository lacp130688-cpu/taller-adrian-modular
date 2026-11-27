/** Structural work-order and consumption types, mirroring persisted rows. */
import type { OrdenServicioFila, OrdenServicioInsert } from "@/cita/domain/entities/cita";
import type { VehiculoFila } from "@/vehiculo/domain/entities/vehiculo";
export type { OrdenServicioFila, OrdenServicioInsert } from "@/cita/domain/entities/cita";
export type { Paginado, RangoPaginado } from "@/cliente/domain/entities/cliente";
/** Derived lifecycle filter, kept in the domain so application never imports `Models`. */
export type FiltroEstadoServicio = "pendiente" | "atendida" | "concluida";
export type OrdenServicioUpdate = Partial<OrdenServicioInsert>;
export interface ConsumoFila { id: number; id_servicio: number; id_repuesto: number; cantidad: number; precio_unitario: number; created_at: string; }
export interface ConsumoConRepuestoFila extends ConsumoFila { repuesto_nombre: string; repuesto_marca: string | null; repuesto_tamano: string | null; repuesto_modelo_aplica: string | null; repuesto_nro_parte: string | null; repuesto_unidad_medida: string | null; }
export type ConsumoInsert = Partial<Pick<ConsumoFila, "id" | "created_at">> & Omit<ConsumoFila, "id" | "created_at">;
export type ConsumoUpdate = Partial<ConsumoInsert>;
export interface OrdenConDetalles { servicio: OrdenServicioFila; vehiculo: VehiculoFila; consumos: ConsumoConRepuestoFila[]; }