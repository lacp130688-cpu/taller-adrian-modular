/** Structural appointment types owned by the domain; they mirror persisted rows. */
import type { Paginado, RangoPaginado } from "@/domain/api";
import type {
  CitaFila,
  CitaMecanicaRow,
  CitaConVehiculo,
  CitaConVehiculoOpcional,
  OrdenServicioFila,
  OrdenServicioInsert,
  ClienteFila,
  VehiculoFila,
} from "@/domain/read-models";
export type {
  CitaFila,
  CitaMecanicaRow,
  CitaConVehiculo,
  CitaConVehiculoOpcional,
  OrdenServicioFila,
  OrdenServicioInsert,
} from "@/domain/read-models";
export type { Paginado, RangoPaginado };

export type CitaEstado = "PROGRAMADA" | "ATENDIDA" | "CANCELADA";
export interface CitaInsert { id?: number; id_vehiculo: number; fecha?: string | null; hora?: string | null; descripcion?: string | null; estado?: CitaEstado; duracion_minutos?: number; confirmada_en?: string | null; created_at?: string; }
export interface CitaUpdate { id_vehiculo?: number; fecha?: string | null; hora?: string | null; descripcion?: string | null; estado?: CitaEstado; duracion_minutos?: number; confirmada_en?: string | null; created_at?: string; }
export interface FiltroCitas { rango?: RangoPaginado; estado?: CitaEstado; idsVehiculo?: number[]; fecha?: string; }
