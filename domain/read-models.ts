/**
 * Slice-neutral structural read models.
 *
 * These type-only contracts mirror persisted rows so slices can consume each
 * other's shapes without importing another slice's entity module.
 */
import type {
  CitaEstado,
  ClienteRango,
  TipoHorarioBloqueado,
  TipoMovimiento,
  TipoRepuesto,
} from "@/domain/api";

type TipoBloqueo = TipoHorarioBloqueado;

/** Persisted appointment row under its legacy name, kept for old importers. */
export type CitaMecanicaRow = { [K in keyof CitaFila]: CitaFila[K] };
export interface CitaFila { id: number; id_vehiculo: number; fecha: string | null; hora: string | null; descripcion: string | null; estado: CitaEstado; duracion_minutos: number; confirmada_en: string | null; created_at: string; }
export interface CitaConVehiculo { cita: CitaFila; vehiculo: VehiculoFila; cliente: ClienteFila; }
export interface CitaConVehiculoOpcional { cita: CitaFila; vehiculo: VehiculoFila | null; cliente: ClienteFila | null; }
export interface OrdenServicioFila { id: number; id_vehiculo: number; id_cita: number | null; descripcion: string | null; mano_obra: number; tiempo_trabajo: number; fecha: string | null; created_at: string; concluido_at: string | null; concluido_por: string | null; }
export interface OrdenServicioInsert { id?: number; id_vehiculo: number; id_cita?: number | null; descripcion?: string | null; mano_obra?: number; tiempo_trabajo?: number; fecha?: string | null; created_at?: string; concluido_at?: string | null; concluido_por?: string | null; }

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

export interface ConsumoFila { id: number; id_servicio: number; id_repuesto: number; cantidad: number; precio_unitario: number; created_at: string; }
export interface ConsumoConRepuestoFila extends ConsumoFila { repuesto_nombre: string; repuesto_marca: string | null; repuesto_tamano: string | null; repuesto_modelo_aplica: string | null; repuesto_nro_parte: string | null; repuesto_unidad_medida: string | null; }

/** Persisted blocked range. `time` columns arrive as `HH:MM:SS`. */
export interface HorarioBloqueadoFila {
  id: number; fecha: string; hora_inicio: string; hora_fin: string;
  motivo: string | null; tipo: TipoBloqueo; recordatorio_minutos: number;
  recordatorio_atendido_at: string | null; created_at: string;
}

export interface RepuestoFila {
  id: number; nombre: string; tipo: TipoRepuesto; marca: string | null;
  nro_parte: string | null; tamano: string | null; modelo_aplica: string | null;
  unidad_medida: string | null; stock_minimo: number | null;
  precio_compra: number; precio_venta: number; cantidad_maxima: number | null;
  created_at: string;
}

/** Persisted catalogue row under its legacy name, kept for old importers. */
export type RepuestoInsumoRow = { [K in keyof RepuestoFila]: RepuestoFila[K] };

export interface MovimientoFila {
  id: number; id_repuesto: number; tipo: TipoMovimiento; cantidad: number;
  fecha: string; motivo: string | null; created_at: string;
}

export type MovimientoInsert = { id_repuesto: number; tipo: TipoMovimiento; cantidad: number } &
  Partial<Pick<MovimientoFila, "id" | "fecha" | "motivo" | "created_at">>;
