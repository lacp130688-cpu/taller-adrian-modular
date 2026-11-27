/**
 * Structural blocked-range types owned by the domain.
 *
 * They mirror the persisted rows without importing Supabase or the legacy
 * data-access tree. The adapter keeps them in sync with the concrete repository.
 */
export type { Paginado, RangoPaginado } from "@/cliente/domain/entities/cliente";

/** Kinds of agenda block, mirroring the database CHECK constraint. */
export type TipoBloqueo = "GENERAL" | "ABASTECIMIENTO";

/** Persisted blocked range. `time` columns arrive as `HH:MM:SS`. */
export interface HorarioBloqueadoFila {
  id: number; fecha: string; hora_inicio: string; hora_fin: string;
  motivo: string | null; tipo: TipoBloqueo; recordatorio_minutos: number;
  recordatorio_atendido_at: string | null; created_at: string;
}

/** Persisted blocked range under its legacy name, kept for old importers. */
export type HorarioBloqueadoRow = { [K in keyof HorarioBloqueadoFila]: HorarioBloqueadoFila[K] };

export interface HorarioBloqueadoInsert {
  id?: number; fecha: string; hora_inicio: string; hora_fin: string;
  motivo?: string | null; tipo?: TipoBloqueo; recordatorio_minutos?: number;
  recordatorio_atendido_at?: string | null; created_at?: string;
}

export interface HorarioBloqueadoUpdate {
  fecha?: string; hora_inicio?: string; hora_fin?: string;
  motivo?: string | null; tipo?: TipoBloqueo; recordatorio_minutos?: number;
  recordatorio_atendido_at?: string | null; created_at?: string;
}
