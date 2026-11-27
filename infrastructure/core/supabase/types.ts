/**
 * Row/Insert/Update types for every table of the assumed database schema.
 *
 * This module is the SINGLE SOURCE OF TRUTH for the shape of the data returned
 * by (and sent to) PostgREST. Repositories must type against these types, never
 * against the looser domain interfaces in `types/*`.
 *
 * NOTE: this schema is ASSUMED and was written before the real Supabase keys
 * exist. Once the project is provisioned, regenerate this file with
 * `npx supabase gen types typescript --project-id <ref> --schema public`
 * and reconcile any difference. The places most likely to drift are marked
 * with `ASSUMPTION:` comments below.
 */
import type {
  CitaEstado,
  ClienteRango,
  TipoHorarioBloqueado,
  TipoMovimiento,
  TipoRepuesto,
} from "@/types/api";
import type { ClienteRow } from "@/cliente/domain/entities/cliente";
import type { VehiculoRow } from "@/vehiculo/domain/entities/vehiculo";
import type { CitaMecanicaRow } from "@/cita/domain/entities/cita";
import type { RepuestoInsumoRow } from "@/inventario/domain/entities/repuesto-inventario";
import type { MovimientoInventarioRow } from "@/inventario/domain/entities/repuesto-inventario";
import type { HorarioBloqueadoRow } from "@/horario-bloqueado/domain/entities/horario-bloqueado";

/** Shape every table entry must satisfy for `SupabaseClient<Database>`. */
type TableDefinition<TRow, TInsert, TUpdate> = {
  Row: TRow;
  Insert: TInsert;
  Update: TUpdate;
  Relationships: {
    foreignKeyName: string;
    columns: string[];
    isOneToOne?: boolean;
    referencedRelation: string;
    referencedColumns: string[];
  }[];
};

// ---------------------------------------------------------------------------
// cliente
// ---------------------------------------------------------------------------

// The legacy `nombre` column is NOT part of these types: `nombres` + `apellidos`
// are the only source of truth. Response DTOs that still expose a `nombre`
// string compute it at the boundary with `nombreCompletoPersona`.

export type { ClienteRow } from "@/cliente/domain/entities/cliente";

/** `id` and `created_at` rely on identity / default now(). */
export type ClienteInsert = {
  id?: number;
  nombres?: string | null;
  apellidos?: string | null;
  telefono?: string | null;
  email?: string | null;
  direccion?: string | null;
  /** Customer rank, see {@link ClienteRow.rango}. */
  rango?: ClienteRango | null;
  /** ASSUMPTION: `auth_uid`, see {@link ClienteRow.auth_uid}. */
  auth_uid?: string | null;
  created_at?: string;
};

/** `id` is never writable through an update. */
export type ClienteUpdate = {
  nombres?: string | null;
  apellidos?: string | null;
  telefono?: string | null;
  email?: string | null;
  direccion?: string | null;
  /** Customer rank, see {@link ClienteRow.rango}. */
  rango?: ClienteRango | null;
  /** ASSUMPTION: `auth_uid`, see {@link ClienteRow.auth_uid}. */
  auth_uid?: string | null;
  created_at?: string;
};

// ---------------------------------------------------------------------------
// vehiculo
// ---------------------------------------------------------------------------

export type { VehiculoRow } from "@/vehiculo/domain/entities/vehiculo";

export type VehiculoInsert = {
  id?: number;
  id_cliente: number;
  placa: string;
  marca?: string | null;
  modelo?: string | null;
  anio?: number | null;
  color?: string | null;
  /** ASSUMPTION: `foto_url`, see {@link VehiculoRow.foto_url}. */
  foto_url?: string | null;
  created_at?: string;
};

export type VehiculoUpdate = {
  id_cliente?: number;
  placa?: string;
  marca?: string | null;
  modelo?: string | null;
  anio?: number | null;
  color?: string | null;
  /** ASSUMPTION: `foto_url`, see {@link VehiculoRow.foto_url}. */
  foto_url?: string | null;
  created_at?: string;
};

// ---------------------------------------------------------------------------
// cita_mecanica
// ---------------------------------------------------------------------------

export type { CitaMecanicaRow } from "@/cita/domain/entities/cita";

export type CitaMecanicaInsert = {
  id?: number;
  id_vehiculo: number;
  fecha?: string | null;
  hora?: string | null;
  descripcion?: string | null;
  /** Defaults to PROGRAMADA in the database. */
  estado?: CitaEstado;
  /** ASSUMPTION: `duracion_minutos`, see {@link CitaMecanicaRow.duracion_minutos}. */
  duracion_minutos?: number;
  /**
   * Auto-confirmation stamp for appointments booked 24 hours ahead or less.
   * Omitted/null means "pending confirmation".
   */
  confirmada_en?: string | null;
  created_at?: string;
};

export type CitaMecanicaUpdate = {
  id_vehiculo?: number;
  fecha?: string | null;
  hora?: string | null;
  descripcion?: string | null;
  estado?: CitaEstado;
  /** ASSUMPTION: `duracion_minutos`, see {@link CitaMecanicaRow.duracion_minutos}. */
  duracion_minutos?: number;
  /** Confirmation timestamp; see {@link CitaMecanicaRow.confirmada_en}. */
  confirmada_en?: string | null;
  created_at?: string;
};

// ---------------------------------------------------------------------------
// servicio_mecanico
// ---------------------------------------------------------------------------

export type ServicioMecanicoRow = {
  id: number;
  id_vehiculo: number;
  /**
   * ASSUMPTION: `id_cita` — added by
   * `supabase/migrations/0008_cita_a_orden_servicio.sql`. The appointment this
   * order belongs to; `null` when the order is not tied to a visit. Set
   * automatically when an appointment is attended, and optionally by the
   * admin's order form.
   */
  id_cita: number | null;
  descripcion: string | null;
  /** Postgres `numeric`, delivered by PostgREST as a JSON number. */
  mano_obra: number;
  tiempo_trabajo: number;
  fecha: string | null;
  created_at: string;
  /**
   * ASSUMPTION: `concluido_at` — added by
   * `supabase/migrations/0010_concluir_trabajo.sql`. Moment the work was closed;
   * `null` while the order is open (and therefore editable). This is the only
   * source of truth for "is this order concluded?".
   */
  concluido_at: string | null;
  /** Email (or user id) of whoever closed the work; `null` while open. */
  concluido_por: string | null;
};

export type ServicioMecanicoInsert = {
  id?: number;
  id_vehiculo: number;
  /** See {@link ServicioMecanicoRow.id_cita}. Optional on a manual creation. */
  id_cita?: number | null;
  descripcion?: string | null;
  mano_obra?: number;
  tiempo_trabajo?: number;
  fecha?: string | null;
  created_at?: string;
  /** See {@link ServicioMecanicoRow.concluido_at}. */
  concluido_at?: string | null;
  concluido_por?: string | null;
};

export type ServicioMecanicoUpdate = {
  id_vehiculo?: number;
  /** See {@link ServicioMecanicoRow.id_cita}. An explicit `null` unlinks. */
  id_cita?: number | null;
  descripcion?: string | null;
  mano_obra?: number;
  tiempo_trabajo?: number;
  fecha?: string | null;
  created_at?: string;
  /** See {@link ServicioMecanicoRow.concluido_at}. An explicit `null` reopens. */
  concluido_at?: string | null;
  concluido_por?: string | null;
};

// ---------------------------------------------------------------------------
// repuesto_insumo
// ---------------------------------------------------------------------------

export type { RepuestoInsumoRow } from "@/inventario/domain/entities/repuesto-inventario";

export type RepuestoInsumoInsert = {
  id?: number;
  nombre: string;
  tipo: TipoRepuesto;
  marca?: string | null;
  nro_parte?: string | null;
  tamano?: string | null;
  modelo_aplica?: string | null;
  unidad_medida?: string | null;
  stock_minimo?: number | null;
  precio_compra?: number;
  precio_venta?: number;
  cantidad_maxima?: number | null;
  created_at?: string;
};

export type RepuestoInsumoUpdate = {
  nombre?: string;
  tipo?: TipoRepuesto;
  marca?: string | null;
  nro_parte?: string | null;
  tamano?: string | null;
  modelo_aplica?: string | null;
  unidad_medida?: string | null;
  stock_minimo?: number | null;
  precio_compra?: number;
  precio_venta?: number;
  cantidad_maxima?: number | null;
  created_at?: string;
};

// ---------------------------------------------------------------------------
// consumo
// ---------------------------------------------------------------------------

export type ConsumoRow = {
  id: number;
  id_servicio: number;
  id_repuesto: number;
  cantidad: number;
  precio_unitario: number;
  created_at: string;
};

export type ConsumoInsert = {
  id?: number;
  id_servicio: number;
  id_repuesto: number;
  cantidad: number;
  precio_unitario: number;
  created_at?: string;
};

export type ConsumoUpdate = {
  id_servicio?: number;
  id_repuesto?: number;
  cantidad?: number;
  precio_unitario?: number;
  created_at?: string;
};

// ---------------------------------------------------------------------------
// movimiento_inventario
// ---------------------------------------------------------------------------

export type { MovimientoInventarioRow } from "@/inventario/domain/entities/repuesto-inventario";

export type MovimientoInventarioInsert = {
  id?: number;
  id_repuesto: number;
  tipo: TipoMovimiento;
  cantidad: number;
  fecha?: string;
  motivo?: string | null;
  created_at?: string;
};

/** Stock movements are an audit ledger: they are never updated, only added. */
export type MovimientoInventarioUpdate = {
  id_repuesto?: number;
  tipo?: TipoMovimiento;
  cantidad?: number;
  fecha?: string;
  motivo?: string | null;
  created_at?: string;
};

// ---------------------------------------------------------------------------
// horario_bloqueado
// ---------------------------------------------------------------------------

export type { HorarioBloqueadoRow } from "@/horario-bloqueado/domain/entities/horario-bloqueado";

/** `fecha`, `hora_inicio` and `hora_fin` are NOT NULL with no defaults. */
export type HorarioBloqueadoInsert = {
  id?: number;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  /** ASSUMPTION: `motivo`, see {@link HorarioBloqueadoRow.motivo}. */
  motivo?: string | null;
  /** Defaults to `GENERAL` in the database when omitted. */
  tipo?: TipoHorarioBloqueado;
  /** Defaults to `15` in the database when omitted. */
  recordatorio_minutos?: number;
  recordatorio_atendido_at?: string | null;
  created_at?: string;
};

/** `id` is never writable through an update. */
export type HorarioBloqueadoUpdate = {
  fecha?: string;
  hora_inicio?: string;
  hora_fin?: string;
  /** ASSUMPTION: `motivo`, see {@link HorarioBloqueadoRow.motivo}. */
  motivo?: string | null;
  tipo?: TipoHorarioBloqueado;
  recordatorio_minutos?: number;
  recordatorio_atendido_at?: string | null;
  created_at?: string;
};

// ---------------------------------------------------------------------------
// comentario
// ---------------------------------------------------------------------------

export type ComentarioRow = {
  id: number;
  id_cliente: number;
  /** Stars 1..5; the range is a CHECK constraint in the database. */
  calificacion: number;
  comentario: string;
  created_at: string;
};

/** `id` and `created_at` rely on identity / default now(). */
export type ComentarioInsert = {
  id?: number;
  id_cliente: number;
  calificacion: number;
  comentario: string;
  created_at?: string;
};

/**
 * Reviews are immutable in the MVP (there is no `ComentarioUpdateSchema`, see
 * `lib/validations/comentario.validation.ts`), but the `TableDefinition`
 * contract still requires an update shape. Every column is optional so the type
 * compiles; nothing in the API ever builds one.
 */
export type ComentarioUpdate = {
  id_cliente?: number;
  calificacion?: number;
  comentario?: string;
  created_at?: string;
};

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------

export type Database = {
  public: {
    Tables: {
      cliente: TableDefinition<ClienteRow, ClienteInsert, ClienteUpdate>;
      vehiculo: TableDefinition<VehiculoRow, VehiculoInsert, VehiculoUpdate>;
      cita_mecanica: TableDefinition<
        CitaMecanicaRow,
        CitaMecanicaInsert,
        CitaMecanicaUpdate
      >;
      servicio_mecanico: TableDefinition<
        ServicioMecanicoRow,
        ServicioMecanicoInsert,
        ServicioMecanicoUpdate
      >;
      repuesto_insumo: TableDefinition<
        RepuestoInsumoRow,
        RepuestoInsumoInsert,
        RepuestoInsumoUpdate
      >;
      consumo: TableDefinition<ConsumoRow, ConsumoInsert, ConsumoUpdate>;
      movimiento_inventario: TableDefinition<
        MovimientoInventarioRow,
        MovimientoInventarioInsert,
        MovimientoInventarioUpdate
      >;
      /** ASSUMPTION: table created by `supabase/migrations/0001_capacidades_extendidas.sql`. */
      horario_bloqueado: TableDefinition<
        HorarioBloqueadoRow,
        HorarioBloqueadoInsert,
        HorarioBloqueadoUpdate
      >;
      /** ASSUMPTION: table created by `supabase/migrations/0001_capacidades_extendidas.sql`. */
      comentario: TableDefinition<ComentarioRow, ComentarioInsert, ComentarioUpdate>;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
  };
};

// ---------------------------------------------------------------------------
// Convenience helpers for generic repositories
// ---------------------------------------------------------------------------

/** All table names in the `public` schema. */
export type TableName = keyof Database["public"]["Tables"];

/** Alias of the `public` schema tables map. */
export type Tables = Database["public"]["Tables"];

/** Row shape of a given table. */
export type TableRow<TName extends TableName> = Tables[TName]["Row"];

/** Insert payload shape of a given table. */
export type TableInsert<TName extends TableName> = Tables[TName]["Insert"];

/** Update payload shape of a given table. */
export type TableUpdate<TName extends TableName> = Tables[TName]["Update"];