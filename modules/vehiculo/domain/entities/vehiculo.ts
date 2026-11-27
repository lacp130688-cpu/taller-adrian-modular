/**
 * Structural vehicle types owned by the domain.
 *
 * They mirror the persisted rows without importing Supabase or the legacy
 * data-access tree. The adapter keeps them in sync with the concrete repository.
 */
export type { Paginado, RangoPaginado } from "@/cliente/domain/entities/cliente";

/** Persisted vehicle row. */
export interface VehiculoFila {
  id: number;
  id_cliente: number;
  placa: string;
  marca: string | null;
  modelo: string | null;
  anio: number | null;
  color: string | null;
  foto_url: string | null;
  created_at: string;
}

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

/** Result of uploading a photo to the `vehiculos` bucket. */
export interface SubidaFoto {
  path: string;
  url: string;
}
