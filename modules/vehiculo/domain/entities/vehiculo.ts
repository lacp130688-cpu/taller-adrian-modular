/**
 * Structural vehicle types owned by the domain.
 *
 * They mirror the persisted rows without importing Supabase or the legacy
 * data-access tree. The adapter keeps them in sync with the concrete repository.
 */
import type {
  VehiculoFila,
  CitaFila,
  OrdenServicioFila,
  ConsumoConRepuestoFila,
} from "@/domain/read-models";
export type { VehiculoFila } from "@/domain/read-models";
export type { Paginado, RangoPaginado } from "@/domain/api";

/** Persisted vehicle row under its legacy name, kept for old importers. */
export type VehiculoRow = { [K in keyof VehiculoFila]: VehiculoFila[K] };

export interface VehiculoInsert {
  id?: number;
  id_cliente: number;
  placa: string;
  marca?: string | null;
  modelo?: string | null;
  anio?: number | null;
  color?: string | null;
  foto_url?: string | null;
  created_at?: string;
}

export interface VehiculoUpdate {
  id_cliente?: number;
  placa?: string;
  marca?: string | null;
  modelo?: string | null;
  anio?: number | null;
  color?: string | null;
  foto_url?: string | null;
  created_at?: string;
}

/** Vehicle with its full workshop history. */
export interface VehiculoConHistorial {
  vehiculo: VehiculoFila;
  citas: CitaFila[];
  servicios: OrdenServicioFila[];
  /** Materials consumed by the service orders above, with the part name. */
  consumos: ConsumoConRepuestoFila[];
}

/** Result of uploading a photo to the `vehiculos` bucket. */
export interface SubidaFoto {
  path: string;
  url: string;
}
