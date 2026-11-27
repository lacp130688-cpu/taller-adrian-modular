/**
 * Data access for `horario_bloqueado`, the agenda ranges the mechanic closes.
 *
 * Pure data access, like every repository: no `ApiError`, no business rule.
 * The one non-trivial query is {@link HorarioBloqueadoRepository.tieneBloqueoEn},
 * whose overlap logic is documented inline.
 */
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type {
  HorarioBloqueadoInsert,
  HorarioBloqueadoRow,
  HorarioBloqueadoUpdate,
} from "@/lib/supabase/types";
import { aMinutos, rangosSeSolapan } from "@/lib/utils/horario";

import { assertNoError, assertRows, assertSingle, type Paginado, type RangoPaginado } from "@/infrastructure/persistence/shared";

/** Optional filters accepted by {@link HorarioBloqueadoRepository.listar}. */
export interface FiltroHorarioBloqueado {
  /** PostgREST window. `null` bounds disable pagination. */
  rango?: RangoPaginado;
}

export class HorarioBloqueadoRepository {
  /** Every block of one day, earliest start first. */
  async listarPorFecha(fecha: string): Promise<HorarioBloqueadoRow[]> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("horario_bloqueado")
      .select("*")
      .eq("fecha", fecha)
      .order("hora_inicio", { ascending: true })
      .order("id", { ascending: true });

    return assertRows({ data, error });
  }

  /** Page of blocks, chronological (date then start time). */
  async listar(filtro: FiltroHorarioBloqueado = {}): Promise<Paginado<HorarioBloqueadoRow>> {
    const supabase = getSupabaseAdmin();

    let query = supabase
      .from("horario_bloqueado")
      .select("*", { count: "exact" })
      .order("fecha", { ascending: true })
      .order("hora_inicio", { ascending: true })
      .order("id", { ascending: true });

    if (filtro.rango !== undefined && filtro.rango.from !== null && filtro.rango.to !== null) {
      query = query.range(filtro.rango.from, filtro.rango.to);
    }

    const { data, count, error } = await query;

    return { data: assertRows({ data, error }), total: count ?? 0 };
  }

  /** Single block by id, or `null` when it does not exist. */
  async obtenerPorId(id: number): Promise<HorarioBloqueadoRow | null> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("horario_bloqueado")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    return assertNoError({ data, error });
  }

  /** Persists a block and returns the stored row. */
  async crear(data: HorarioBloqueadoInsert): Promise<HorarioBloqueadoRow> {
    const supabase = getSupabaseAdmin();

    const { data: row, error } = await supabase
      .from("horario_bloqueado")
      .insert(data)
      .select("*")
      .single();

    return assertSingle({ data: row, error });
  }

  /** Updates a block. Returns `null` when the id does not exist. */
  async actualizar(id: number, data: HorarioBloqueadoUpdate): Promise<HorarioBloqueadoRow | null> {
    const supabase = getSupabaseAdmin();

    const { data: row, error } = await supabase
      .from("horario_bloqueado")
      .update(data)
      .eq("id", id)
      .select("*")
      .maybeSingle();

    return assertNoError({ data: row, error });
  }

  /**
   * Stamps the acknowledgement time of an `ABASTECIMIENTO` reminder.
   *
   * The timestamp is computed by the service, not here: a repository only moves
   * data. Returns `null` when the id does not exist.
   */
  async marcarRecordatorioAtendido(
    id: number,
    atendidoAt: string
  ): Promise<HorarioBloqueadoRow | null> {
    const supabase = getSupabaseAdmin();

    const { data: row, error } = await supabase
      .from("horario_bloqueado")
      .update({ recordatorio_atendido_at: atendidoAt })
      .eq("id", id)
      .select("*")
      .maybeSingle();

    return assertNoError({ data: row, error });
  }

  /** Hard delete. Returns `false` when no row matched. */
  async eliminar(id: number): Promise<boolean> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("horario_bloqueado")
      .delete()
      .eq("id", id)
      .select("id");

    return assertRows({ data, error }).length > 0;
  }

  /**
   * Whether any block of `fecha` overlaps `[horaInicio, horaFin)`.
   *
   * OVERLAP RULE (half-open ranges): a block is hit when
   * `block.start < horaFin AND block.end > horaInicio` - i.e.
   * `rangosSeSolapan`. Strict comparisons mean a block ending exactly when the
   * requested range starts does NOT count, so back-to-back bookings stay legal.
   *
   * WHY THE FILTER RUNS IN MEMORY: PostgREST cannot express time arithmetic,
   * so there is no way to ask the database for "ranges that intersect" without
   * a `computed` column or an RPC. A day holds very few blocks (the mechanic
   * closes a couple of ranges at most), so fetching `fecha = ?` and testing
   * here is correct and cheap. Seconds are normalised through `aMinutos`
   * because PostgREST serialises `time` as `HH:MM:SS`.
   */
  async tieneBloqueoEn(fecha: string, horaInicio: string, horaFin: string): Promise<boolean> {
    const bloqueos = await this.listarPorFecha(fecha);

    const inicio = aMinutos(horaInicio);
    const fin = aMinutos(horaFin);

    return bloqueos.some((bloqueo) =>
      rangosSeSolapan(inicio, fin, aMinutos(bloqueo.hora_inicio), aMinutos(bloqueo.hora_fin))
    );
  }
}
