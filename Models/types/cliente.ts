/**
 * `cliente` table - a workshop customer.
 *
 * Mirrors the assumed database shape. The authoritative Row/Insert/Update
 * types used by repositories live in `lib/supabase/types.ts`.
 *
 * The display name is derived from `nombres` + `apellidos`; the legacy
 * `cliente.nombre` column is not part of the persisted shape.
 */

/** Full row as returned by the database. */
export interface Cliente {
  id: number;
  nombres: string | null;
  apellidos: string | null;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  /**
   * Supabase Auth user id linked to this customer.
   * Added by `supabase/migrations/0001_capacidades_extendidas.sql` at the
   * user's express request (forbidden by the original spec); `null` when the
   * row has no account. Authoritative typing lives in `lib/supabase/types.ts`.
   */
  auth_uid?: string | null;
  /** timestamptz, serialised as an ISO 8601 string. */
  created_at: string;
}

/** Payload accepted when creating a customer. */
export interface ClienteCreate {
  nombres: string;
  apellidos: string;
  telefono?: string | null;
  email?: string | null;
  direccion?: string | null;
}

/**
 * Payload accepted when updating a customer.
 *
 * `id` and `created_at` are intentionally absent: they are never client-writable.
 */
export type ClienteUpdate = Partial<ClienteCreate>;