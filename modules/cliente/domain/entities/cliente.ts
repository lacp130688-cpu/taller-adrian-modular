/**
 * Structural customer types owned by the domain.
 *
 * `domain` cannot import `@/lib/supabase/types`, so these shapes mirror the
 * persisted rows without depending on the data-access layer. The adapter is
 * responsible for keeping them in sync with the concrete repository; no runtime
 * mapping is needed because the shapes are structurally identical.
 */
import type { CitaFila, OrdenServicioFila } from "@/cita/domain/entities/cita";
import type { ConsumoConRepuestoFila } from "@/servicio/domain/entities/servicio";
import type { VehiculoFila } from "@/vehiculo/domain/entities/vehiculo";

/** Customer rank, mirrored from the database check constraint. */
export type ClienteRango = "CONOCIO" | "RECOMENDADO" | "RECURRENTE";

/** Persisted customer row. */
export interface ClienteFila {
  id: number;
  nombres: string | null;
  apellidos: string | null;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  auth_uid: string | null;
  rango: ClienteRango | null;
  created_at: string;
}

/** Persisted customer row under its legacy name, kept for old importers. */
export type ClienteRow = { [K in keyof ClienteFila]: ClienteFila[K] };

/** Insert payload accepted by the repository. */
export interface ClienteInsert {
  id?: number;
  nombres?: string | null;
  apellidos?: string | null;
  telefono?: string | null;
  email?: string | null;
  direccion?: string | null;
  auth_uid?: string | null;
  rango?: ClienteRango | null;
  created_at?: string;
}

/** Update payload accepted by the repository. `id` is never writable. */
export interface ClienteUpdate {
  nombres?: string | null;
  apellidos?: string | null;
  telefono?: string | null;
  email?: string | null;
  direccion?: string | null;
  auth_uid?: string | null;
  rango?: ClienteRango | null;
  created_at?: string;
}

/** Full workshop history of a customer. */
export interface ClienteConHistorial {
  cliente: ClienteFila;
  vehiculos: VehiculoFila[];
  /** Appointments of every vehicle owned by the customer. */
  citas: CitaFila[];
  /** Service orders of every vehicle owned by the customer. */
  servicios: OrdenServicioFila[];
  /** Materials consumed by those service orders, with the part details. */
  consumos: ConsumoConRepuestoFila[];
}

export type { Paginado, RangoPaginado } from "@/domain/api";
