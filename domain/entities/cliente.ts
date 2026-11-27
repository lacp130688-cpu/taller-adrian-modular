/**
 * Structural customer types owned by the domain.
 *
 * `domain` cannot import `@/lib/supabase/types`, so these shapes mirror the
 * persisted rows without depending on the data-access layer. The adapter is
 * responsible for keeping them in sync with the concrete repository; no runtime
 * mapping is needed because the shapes are structurally identical.
 */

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

/** Inclusive PostgREST window; `null` disables pagination. */
export interface RangoPaginado {
  from: number | null;
  to: number | null;
}

/** `{ data, total }` envelope returned by every list operation. */
export interface Paginado<TData> {
  data: TData[];
  total: number;
}
