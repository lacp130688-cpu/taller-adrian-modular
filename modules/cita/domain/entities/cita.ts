/** Structural appointment types owned by the domain; they mirror persisted rows. */
import type { Paginado, RangoPaginado } from "@/domain/api";
import type { ClienteFila } from "@/cliente/domain/entities/cliente";
import type { VehiculoFila } from "@/vehiculo/domain/entities/vehiculo";
export type { Paginado, RangoPaginado };

export type CitaEstado = "PROGRAMADA" | "ATENDIDA" | "CANCELADA";
/** Persisted appointment row under its legacy name, kept for old importers. */
export type CitaMecanicaRow = { [K in keyof CitaFila]: CitaFila[K] };
export interface CitaFila { id: number; id_vehiculo: number; fecha: string | null; hora: string | null; descripcion: string | null; estado: CitaEstado; duracion_minutos: number; confirmada_en: string | null; created_at: string; }
export interface CitaInsert { id?: number; id_vehiculo: number; fecha?: string | null; hora?: string | null; descripcion?: string | null; estado?: CitaEstado; duracion_minutos?: number; confirmada_en?: string | null; created_at?: string; }
export interface CitaUpdate { id_vehiculo?: number; fecha?: string | null; hora?: string | null; descripcion?: string | null; estado?: CitaEstado; duracion_minutos?: number; confirmada_en?: string | null; created_at?: string; }
export interface FiltroCitas { rango?: RangoPaginado; estado?: CitaEstado; idsVehiculo?: number[]; fecha?: string; }
export interface CitaConVehiculo { cita: CitaFila; vehiculo: VehiculoFila; cliente: ClienteFila; }
export interface CitaConVehiculoOpcional { cita: CitaFila; vehiculo: VehiculoFila | null; cliente: ClienteFila | null; }
export interface OrdenServicioFila { id: number; id_vehiculo: number; id_cita: number | null; descripcion: string | null; mano_obra: number; tiempo_trabajo: number; fecha: string | null; created_at: string; concluido_at: string | null; concluido_por: string | null; }
export interface OrdenServicioInsert { id?: number; id_vehiculo: number; id_cita?: number | null; descripcion?: string | null; mano_obra?: number; tiempo_trabajo?: number; fecha?: string | null; created_at?: string; concluido_at?: string | null; concluido_por?: string | null; }
