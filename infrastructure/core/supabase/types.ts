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

export type ClienteRow = {
  id: number;
  /** Given names (1-3 tokens), normalized. Nullable during migration/backfill. */
  nombres: string | null;
  /** Surnames (1-2 tokens), normalized. Nullable during migration/backfill. */
  apellidos: string | null;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  /**
   * ASSUMPTION: `auth_uid` — added by `supabase/migrations/0001_capacidades_extendidas.sql`
   * at the user's express request (it was forbidden by the original spec).
   * Links the customer row to `auth.users.id`; `null` for rows with no account.
   */
  auth_uid: string | null;
  /**
   * Customer rank. `null` means "not classified yet" - existing rows are not
   * silently labelled RECURRENTE. Column added by
   * `supabase/migrations/0020_cliente_rango.sql`.
   */
  rango: ClienteRango | null;
  created_at: string;
};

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

export type VehiculoRow = {
  id: number;
  id_cliente: number;
  placa: string;
  marca: string | null;
  modelo: string | null;
  anio: number | null;
  color: string | null;
  /**
   * ASSUMPTION: `foto_url` — added by `supabase/migrations/0001_capacidades_extendidas.sql`
   * at the user's express request. Key/URL of the object in the `vehiculos`
   * Storage bucket; the binary is never stored in the database.
   */
  foto_url: string | null;
  created_at: string;
};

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

export type CitaMecanicaRow = {
  id: number;
  id_vehiculo: number;
  /** `date` column -> `YYYY-MM-DD`. */
  fecha: string | null;
  /** `time` column -> `HH:mm`. */
  hora: string | null;
  descripcion: string | null;
  /**
   * ASSUMPTION: the column is `text`, but the spec constrains it to a closed
   * set of strings, so it is typed as the union. Widen to `string` if the real
   * column turns out to be free-form text.
   */
  estado: CitaEstado;
  /**
   * ASSUMPTION: `duracion_minutos` — added by
   * `supabase/migrations/0001_capacidades_extendidas.sql` at the user's
   * express request. Appointments are booked in slots of at least 60 minutes.
   */
  duracion_minutos: number;
  /**
   * When the customer (or the admin on their behalf) confirmed attendance.
   * `NULL` means "not confirmed yet": the appointment stays PROGRAMADA and
   * keeps its slot; the UI derives pending/overdue from `fecha`/`hora`.
   * Added by `supabase/migrations/0021_cita_confirmacion.sql`.
   */
  confirmada_en: string | null;
  created_at: string;
};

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

export type RepuestoInsumoRow = {
  id: number;
  nombre: string;
  tipo: TipoRepuesto;
  marca: string | null;
  /** Código de parte / referencia del fabricante (opcional). */
  nro_parte: string | null;
  /** Talla o medida del ítem (opcional), ej. "13 pulg", "5W-30", "1 L". */
  tamano: string | null;
  /** Modelos de vehículo donde aplica (opcional). */
  modelo_aplica: string | null;
  unidad_medida: string | null;
  /** ASSUMPTION: the assumed DDL has a default but no NOT NULL. */
  stock_minimo: number | null;
  precio_compra: number;
  precio_venta: number;
  /**
   * Tope maximo de cantidad por orden de servicio, sumando todas sus lineas de
   * consumo. `null` = sin tope (se puede consumir sin limite).
   */
  cantidad_maxima: number | null;
  created_at: string;
};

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

export type MovimientoInventarioRow = {
  id: number;
  id_repuesto: number;
  tipo: TipoMovimiento;
  /** Always positive; `tipo` encodes the direction. */
  cantidad: number;
  /** timestamptz, defaults to now(). */
  fecha: string;
  /**
   * Optional audit note, set only by system-generated compensating movements
   * (consumption reversion, quantity adjustment, part change). `null` for
   * regular entrances/exits.
   */
  motivo: string | null;
  created_at: string;
};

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

export type HorarioBloqueadoRow = {
  id: number;
  /** `date` column -> `YYYY-MM-DD`. */
  fecha: string;
  /**
   * `time` column -> `HH:MM:SS`. PostgREST serialises Postgres `time` WITH
   * seconds, so reads must tolerate `09:00:00` while writes send `09:00`
   * (`lib/utils/horario.ts` normalises both through `aMinutos`).
   */
  hora_inicio: string;
  /** `time` column -> `HH:MM:SS`, see {@link HorarioBloqueadoRow.hora_inicio}. */
  hora_fin: string;
  /**
   * ASSUMPTION: `motivo` — column of `horario_bloqueado` as created by
   * `supabase/migrations/0001_capacidades_extendidas.sql` (nullable TEXT, no
   * CHECK); hand-written here because the generated types predate that table.
   */
  motivo: string | null;
  /**
   * ASSUMPTION: `tipo`, `recordatorio_minutos` and `recordatorio_atendido_at`
   * were added by `supabase/migrations/0019_bloqueo_abastecimiento.sql`. The
   * first two are NOT NULL with defaults, so they always arrive on a read; the
   * third is NULL while the reminder is still pending.
   */
  tipo: TipoHorarioBloqueado;
  /** Minutes before `hora_fin` at which the panel starts reminding. */
  recordatorio_minutos: number;
  /** When the admin acknowledged the reminder; `null` means still pending. */
  recordatorio_atendido_at: string | null;
  created_at: string;
};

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