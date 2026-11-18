/**
 * `servicio_mecanico` and `consumo` tables.
 *
 * `consumo` holds the materials applied to a service order, so it lives next to
 * its parent entity.
 */

/** Full row as returned by the database. */
export interface ServicioMecanico {
  id: number;
  id_vehiculo: number;
  descripcion: string | null;
  /** Labor cost in currency units. DB column is `numeric`. */
  mano_obra: number;
  /** Labor duration in minutes (assumed unit). */
  tiempo_trabajo: number;
  /** `date` column, serialised as `YYYY-MM-DD`. */
  fecha: string | null;
  created_at: string;
  /**
   * When the work was closed. `null` means the order is open and editable.
   * Added by `supabase/migrations/0010_concluir_trabajo.sql`.
   */
  concluido_at: string | null;
  /** Email (or user id) of whoever closed the work; `null` while open. */
  concluido_por: string | null;
}

/** Payload accepted when creating a service order. */
export interface ServicioMecanicoCreate {
  id_vehiculo: number;
  descripcion?: string | null;
  mano_obra?: number;
  tiempo_trabajo?: number;
  fecha?: string | null;
}

/** Payload accepted when updating a service order. */
export type ServicioMecanicoUpdate = Partial<ServicioMecanicoCreate>;

/** Full row as returned by the database: materials consumed by a service. */
export interface Consumo {
  id: number;
  id_servicio: number;
  id_repuesto: number;
  cantidad: number;
  /** Unit price captured at the moment of consumption. DB column is `numeric`. */
  precio_unitario: number;
  created_at: string;
}

/** Payload accepted when adding materials to a service order. */
export interface ConsumoCreate {
  id_servicio: number;
  id_repuesto: number;
  cantidad: number;
  precio_unitario: number;
}

/** Payload accepted when updating a consumption line. */
export type ConsumoUpdate = Partial<ConsumoCreate>;