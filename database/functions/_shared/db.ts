/**
 * The Supabase client and the row types the Edge Functions read.
 *
 * WHY THE ROW TYPES ARE DECLARED HERE AND NOT IMPORTED
 * `lib/supabase/types.ts` is the single source of truth for the Next.js side,
 * but it cannot be imported from here: it starts with
 * `import type { CitaEstado } from "@/types/api"`, and that `@/` alias only
 * exists in `tsconfig.json` for the Next build. Deno resolves nothing from
 * `tsconfig.json` - it uses the `imports` map in `supabase/functions/deno.json` -
 * so a relative import of that file would break every function at deploy time
 * with an "unresolved specifier" error.
 *
 * These declarations are therefore a MIRROR, not a copy to be edited freely:
 * when `lib/supabase/types.ts` is regenerated from the real database
 * (`npx supabase gen types typescript ...`), these must be reconciled by hand.
 * They are kept deliberately minimal - only the columns these functions read.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Roles carried by the auth metadata, mirroring `USER_ROLES` in `types/api.ts`. */
export type UserRole = "ADMIN" | "CLIENTE";

/** Movement direction, mirroring `TIPOS_MOVIMIENTO`. */
export type TipoMovimiento = "ENTRADA" | "SALIDA";

/** Part category, mirroring `TIPOS_REPUESTO`. */
export type TipoRepuesto =
  | "FRENOS"
  | "MOTOR"
  | "SUSPENSION_DIRECCION"
  | "TRANSMISION"
  | "ELECTRICO_ILUMINACION"
  | "FILTROS"
  | "ACEITES_LUBRICANTES"
  | "REFRIGERACION"
  | "CARROCERIA"
  | "INSUMOS"
  | "OTROS";

// ---------------------------------------------------------------------------
// Row types
// ---------------------------------------------------------------------------

export type ClienteRow = {
  id: number;
  // `nombre` was a derived legacy column; the atomic fields are the source of truth.
  nombres: string | null;
  apellidos: string | null;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  created_at: string;
}

export type VehiculoRow = {
  id: number;
  id_cliente: number;
  placa: string;
  marca: string | null;
  modelo: string | null;
  /** Spanish spelling kept verbatim: the COLUMN is named `anio`, not `año`. */
  anio: number | null;
  color: string | null;
  created_at: string;
}

export type ServicioMecanicoRow = {
  id: number;
  id_vehiculo: number;
  descripcion: string | null;
  /** Postgres `numeric`, delivered by PostgREST as a JSON number. */
  mano_obra: number;
  /** `date` column -> `YYYY-MM-DD`. */
  fecha: string | null;
  created_at: string;
  /** Timestamp of the work closure; `null` while the order is still open. */
  concluido_at: string | null;
  /** Email or user id of whoever closed the work; `null` while open. */
  concluido_por: string | null;
}

export type ConsumoRow = {
  id: number;
  id_servicio: number;
  id_repuesto: number;
  cantidad: number;
  /** Frozen historical unit price - never re-read from the catalogue. */
  precio_unitario: number;
  created_at: string;
}

export type RepuestoInsumoRow = {
  id: number;
  nombre: string;
  tipo: TipoRepuesto;
  marca: string | null;
  unidad_medida: string | null;
  stock_minimo: number | null;
  precio_compra: number;
  precio_venta: number;
  /** Maximum quantity per service order. `null` = no limit. */
  cantidad_maxima: number | null;
  created_at: string;
}

export type MovimientoInventarioRow = {
  id: number;
  id_repuesto: number;
  tipo: TipoMovimiento;
  /** Always positive; `tipo` encodes the direction. */
  cantidad: number;
  /** timestamptz, defaults to now() in the database. */
  fecha: string;
  created_at: string;
}

// ---------------------------------------------------------------------------
// Insert payloads
// ---------------------------------------------------------------------------

export type MovimientoInventarioInsert = {
  id_repuesto: number;
  tipo: TipoMovimiento;
  cantidad: number;
  /** Omitted when absent, so the database stamps `now()`. */
  fecha?: string;
}

/**
 * Update payload of a movement.
 *
 * The ledger is append-only audit data and nothing in this project updates it -
 * the type exists only to satisfy `GenericTable`. It is intentionally permissive
 * rather than mirroring every column.
 */
export type MovimientoInventarioUpdate = Record<string, never>;

/** A consumption line joined with the part it applied. */
export type ConsumoConRepuesto = ConsumoRow & {
  repuesto_nombre: string;
};

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------

/**
 * Minimal table contract expected by `SupabaseClient`.
 *
 * Every table MUST carry a usable `Insert` and `Update`, even for the ones these
 * functions only read: `SupabaseClient<Database>` is constrained to
 * `GenericSchema`, and a `never` there makes the whole schema fail the
 * constraint, which silently collapses every query result to `never` instead of
 * producing a clear error. Read-only tables therefore get a permissive shape via
 * {@link ReadOnlyTable}, which is honest about the fact that no write is issued
 * against them.
 *
 * `Functions` is deliberately `[_ in never]: never`: the assumed schema exposes
 * NO Postgres function, so `supabase.rpc(...)` has no valid name to call. That is
 * a load-bearing fact, not a placeholder - `registrar-salida` branches on it.
 */
type TableDefinition<TRow, TInsert, TUpdate> = {
  Row: TRow;
  Insert: TInsert;
  Update: TUpdate;
  Relationships: [];
};

/**
 * A table these functions only ever SELECT from.
 *
 * `Record<string, never>` satisfies `GenericTable` while making an accidental
 * `.insert()` on it fail loudly, which is the behaviour we want.
 */
type ReadOnlyTable<TRow> = TableDefinition<TRow, Record<string, never>, Record<string, never>>;

export type Database = {
  public: {
    Tables: {
      cliente: ReadOnlyTable<ClienteRow>;
      vehiculo: ReadOnlyTable<VehiculoRow>;
      servicio_mecanico: ReadOnlyTable<ServicioMecanicoRow>;
      consumo: ReadOnlyTable<ConsumoRow>;
      repuesto_insumo: ReadOnlyTable<RepuestoInsumoRow>;
      movimiento_inventario: TableDefinition<
        MovimientoInventarioRow,
        MovimientoInventarioInsert,
        MovimientoInventarioUpdate
      >;
    };
    Views: { [_ in never]: never };
    /** No RPC exists in the assumed schema. See the note above. */
    Functions: { [_ in never]: never };
  };
};

/** Typed client returned by {@link createDbClient}. */
export type DbClient = SupabaseClient<Database>;

/**
 * Builds a Supabase client for the current request.
 *
 * `SUPABASE_URL` and `SUPABASE_ANON_KEY` are injected by the Supabase Edge
 * Runtime in production and read from `supabase/functions/.env` under
 * `supabase functions serve`. The ANON key is the correct choice, not the
 * service role key: the spec makes Row Level Security part of the contract, so
 * these functions must be subject to the same policies as the REST API rather
 * than bypassing them.
 *
 * `persistSession`/`autoRefreshToken` are off because the token arrives on every
 * request in the `Authorization` header; there is no cookie jar and nothing to
 * refresh.
 *
 * @throws {Error} When a variable is missing. This is a deployment fault, never
 *   an end-user one, so the message is intentionally English and must not be
 *   surfaced in an HTTP response - `handleError` turns it into an opaque 500.
 */
export function createDbClient(): DbClient {
  const supabaseUrl = requireEnv("SUPABASE_URL");
  const supabaseAnonKey = requireEnv("SUPABASE_ANON_KEY");

  return createClient<Database>(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

/** Reads a required environment variable, failing loudly when it is absent. */
function requireEnv(name: "SUPABASE_URL" | "SUPABASE_ANON_KEY"): string {
  const value = Deno.env.get(name);

  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(
      `Missing environment variable ${name}. Set it with \`supabase secrets set ${name}=<value>\` ` +
        `or through supabase/functions/.env when running \`supabase functions serve\`.`
    );
  }

  return value.trim();
}