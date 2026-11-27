/**
 * `vehiculo` table - a vehicle owned by a customer.
 *
 * Note the column is spelled `anio` (not `year`) and is nullable.
 */

/** Full row as returned by the database. */
export interface Vehiculo {
  id: number;
  id_cliente: number;
  placa: string;
  marca: string | null;
  modelo: string | null;
  /** Model year. Nullable in the database; empty string is NOT a valid value. */
  anio: number | null;
  color: string | null;
  created_at: string;
}

/** Payload accepted when creating a vehicle. */
export interface VehiculoCreate {
  id_cliente: number;
  placa: string;
  marca?: string | null;
  modelo?: string | null;
  anio?: number | null;
  color?: string | null;
}

/** Payload accepted when updating a vehicle. `placa` is optional here. */
export type VehiculoUpdate = Partial<VehiculoCreate>;