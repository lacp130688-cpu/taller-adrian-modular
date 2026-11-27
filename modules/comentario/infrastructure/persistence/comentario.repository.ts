/**
 * Data access for `comentario`, the public reviews shown on the landing page.
 *
 * SERVICE ROLE FOR EVERY OPERATION
 * `comentario` and `horario_bloqueado` are the only two tables with Row Level
 * Security ENABLED - see `supabase/migrations/0001_capacidades_extendidas.sql`
 * section 5. This repository therefore reaches the table with the service-role
 * client for BOTH reads and writes:
 *
 *   - SELECT  -> policy `comentario_select_publico` (`USING (true)`, all roles).
 *   - INSERT  -> policy `comentario_insert_autenticado` is `TO authenticated`.
 *   - UPDATE/DELETE -> NO policy exists, which is exactly what the migration
 *                means by "UPDATE/DELETE no se politican: el backend decide".
 *
 * Authorization is enforced at the application layer, not by RLS: this backend
 * is stateless, validates the caller's JWT itself, and never hands a Supabase
 * session to the anon client - so an authenticated write through the anon key
 * would always be rejected with 42501 (mapped to a 403). Using the service-role
 * client everywhere keeps the repository correct regardless of the RLS policies,
 * because the service role bypasses them; every other table in this API follows
 * the same rule. The workshop's ">= 2 citas ATENDIDA" gate before an insert
 * lives in `ComentarioService`.
 *
 * NOTE on relations: composed reads use two explicit queries and stitch the
 * result in TypeScript. PostgREST embeds (`select("*, cliente:cliente(nombres, apellidos)")`)
 * do not type-check against the hand-written `Relationships` in
 * `lib/supabase/types.ts`, for the reason documented at the top of
 * `cliente.repository.ts`.
 */
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { ComentarioInsert, ComentarioRow } from "@/lib/supabase/types";
import { nombreCompletoPersona } from "@/lib/validations/reglas";

import { assertNoError, assertRows, assertSingle, type Paginado, type RangoPaginado } from "@/infrastructure/persistence/shared";

/**
 * A review joined with the display name of its author.
 *
 * `nombre_cliente` is `null` when the customer row disappeared (the FK is
 * `ON DELETE CASCADE`, so this can only happen mid-read); the public shape keeps
 * the field nullable instead of pretending every review has an author.
 */
export type ComentarioFila = ComentarioRow & { nombre_cliente: string | null };

/** Optional filters accepted by {@link ComentarioRepository.listarPublicos}. */
export interface FiltroComentarios {
  /** PostgREST window. `null` bounds disable pagination. */
  rango?: RangoPaginado;
}

export class ComentarioRepository {
  /**
   * Page of published reviews, newest first, each carrying its author's name.
   *
   * TWO QUERIES ON PURPOSE:
   *   1. the page of `comentario` rows (with `count: "exact"` for `total`),
   *   2. the `cliente` rows for the ids that page actually touches.
   *
   * Fetching the names of only the visible page keeps the second query bounded
   * by `limit` instead of by the size of the review list, and it avoids the
   * PostgREST embed that the hand-written types cannot resolve.
   */
  async listarPublicos(filtro: FiltroComentarios = {}): Promise<Paginado<ComentarioFila>> {
    const supabase = getSupabaseAdmin();

    let query = supabase
      .from("comentario")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });

    if (filtro.rango !== undefined && filtro.rango.from !== null && filtro.rango.to !== null) {
      query = query.range(filtro.rango.from, filtro.rango.to);
    }

    const { data, count, error } = await query;

    // PostgREST answers 416 (`PGRST103`, "requested range not satisfiable")
    // when the requested window starts past the last row - e.g. `page=5` on a
    // review list that no longer has that many pages. That is an empty page,
    // not a failure: answer it as such, with a fresh count so `meta.total`
    // stays truthful and the client keeps its pagination coherent.
    if (error?.code === "PGRST103") {
      return { data: [], total: await this.contar() };
    }

    const filas = assertRows({ data, error });

    if (filas.length === 0) {
      return { data: [], total: count ?? 0 };
    }

    const ids = Array.from(new Set(filas.map((fila) => fila.id_cliente)));

    const { data: clientesData, error: clientesError } = await supabase
      .from("cliente")
      .select("id, nombres, apellidos")
      .in("id", ids);

    const nombres = new Map(
      assertRows({ data: clientesData, error: clientesError }).map((cliente) => [
        cliente.id,
        nombreCompletoPersona(cliente.nombres ?? "", cliente.apellidos ?? ""),
      ])
    );

    return {
      data: filas.map((fila) => ({
        ...fila,
        nombre_cliente: nombres.get(fila.id_cliente) ?? null,
      })),
      total: count ?? 0,
    };
  }

  /** Total number of published reviews. */
  async contar(): Promise<number> {
    const supabase = getSupabaseAdmin();

    const { count, error } = await supabase
      .from("comentario")
      .select("*", { count: "exact", head: true });

    return assertNoError({ data: count, error }) ?? 0;
  }

  /** Single review by id, or `null` when it does not exist. */
  async obtenerPorId(id: number): Promise<ComentarioRow | null> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("comentario")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    return assertNoError({ data, error });
  }

  /**
   * Persists a review and returns the stored row.
   *
   * SERVICE ROLE: see the RLS note at the top of this file - the anon key has
   * no INSERT policy on `comentario`.
   */
  async crear(data: ComentarioInsert): Promise<ComentarioRow> {
    const supabase = getSupabaseAdmin();

    const { data: row, error } = await supabase
      .from("comentario")
      .insert(data)
      .select("*")
      .single();

    return assertSingle({ data: row, error });
  }

  /**
   * Hard delete. Returns `false` when no row matched.
   *
   * SERVICE ROLE, for the same reason as {@link crear}: `comentario` has RLS
   * enabled and no UPDATE/DELETE policy, so only the service role may write.
   */
  async eliminar(id: number): Promise<boolean> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase.from("comentario").delete().eq("id", id).select("id");

    return assertRows({ data, error }).length > 0;
  }

  /**
   * How many APPOINTMENTS the customer has already had attended - the gate for
   * `POST /api/comentarios` ("al menos 2 citas previas ya hechas").
   *
   * THE JOIN GOES THROUGH THE VEHICLE, NOT DIRECTLY.
   * `cita_mecanica` has no `id_cliente` column: an appointment belongs to a
   * `vehiculo`, and the vehicle belongs to a `cliente`. Counting rows with
   * `id_cliente` on the appointment table would be a column that does not
   * exist, so the count is resolved in two steps:
   *
   *   1. `vehiculo.id_cliente = <id>`  -> the customer's vehicle ids.
   *   2. `cita_mecanica.estado = 'ATENDIDA' AND id_vehiculo IN (<ids>)`.
   *
   * Both are PostgREST queries with `count: "exact"` on the second one, so the
   * database does the counting and the result never depends on how many rows
   * come back. A customer with no vehicles short-circuits to `0` instead of
   * issuing `IN ()`, which PostgREST treats as an invalid empty list (the same
   * guard `ClienteRepository.obtenerConHistorial` uses).
   */
  async contarCitasAtendidasPorCliente(idCliente: number): Promise<number> {
    const supabase = getSupabaseAdmin();

    const { data: vehiculoData, error: vehiculoError } = await supabase
      .from("vehiculo")
      .select("id")
      .eq("id_cliente", idCliente);

    const vehiculoIds = assertRows({ data: vehiculoData, error: vehiculoError }).map(
      (vehiculo) => vehiculo.id
    );

    if (vehiculoIds.length === 0) {
      return 0;
    }

    const { count, error } = await supabase
      .from("cita_mecanica")
      .select("*", { count: "exact", head: true })
      .eq("estado", "ATENDIDA")
      .in("id_vehiculo", vehiculoIds);

    return assertNoError({ data: count, error }) ?? 0;
  }
}
