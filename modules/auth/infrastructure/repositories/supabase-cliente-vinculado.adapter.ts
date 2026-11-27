/**
 * Adapter for the `cliente` row linked to a freshly created auth user.
 *
 * This owns the only direct `cliente` write in account creation. The driver's
 * `{ data, error }` is returned unchanged: `handleApiError` recognises a raw
 * PostgREST error structurally, so narrowing or wrapping it would change the
 * HTTP contract. No compensation happens here; that stays with the caller.
 */
import type { PostgrestError } from "@supabase/supabase-js";

import type {
  ClienteVinculadoPort,
  DatosClienteVinculado,
  ResultadoInsercionCliente,
} from "@/auth/domain/ports/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export class SupabaseClienteVinculadoAdapter implements ClienteVinculadoPort<PostgrestError> {
  async insertar(
    datos: DatosClienteVinculado
  ): Promise<ResultadoInsercionCliente<PostgrestError>> {
    const { data, error } = await getSupabaseAdmin()
      .from("cliente")
      .insert({
        nombres: datos.nombres,
        apellidos: datos.apellidos,
        telefono: datos.telefono,
        email: datos.email,
        auth_uid: datos.auth_uid,
      })
      .select("id")
      .single();

    return { data, error };
  }
}
