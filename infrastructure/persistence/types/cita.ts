/**
 * `cita_mecanica` table - a service appointment booked for a vehicle.
 */
import type { CitaEstado } from "./api";

/** Full row as returned by the database. */
export interface CitaMecanica {
  id: number;
  id_vehiculo: number;
  /** `date` column, serialised as `YYYY-MM-DD`. */
  fecha: string | null;
  /** `time` column, serialised as `HH:mm`. */
  hora: string | null;
  descripcion: string | null;
  estado: CitaEstado;
  created_at: string;
}

/** Payload accepted when booking an appointment. `estado` defaults to `PROGRAMADA`. */
export interface CitaMecanicaCreate {
  id_vehiculo: number;
  fecha?: string | null;
  hora?: string | null;
  descripcion?: string | null;
  estado?: CitaEstado;
}

/** Payload accepted when updating an appointment. */
export type CitaMecanicaUpdate = Partial<CitaMecanicaCreate>;