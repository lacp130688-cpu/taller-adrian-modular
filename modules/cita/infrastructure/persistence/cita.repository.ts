/**
 * Data access for `cita_mecanica`.
 *
 * The `estado` column is a `text` constrained by the application to
 * PROGRAMADA / ATENDIDA / CANCELADA; the closed set itself lives in
 * `types/api.ts` and the enforcement in `CitaService`.
 */
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type {
  CitaMecanicaInsert,
  CitaMecanicaRow,
  CitaMecanicaUpdate,
  ClienteRow,
  VehiculoRow,
} from "@/lib/supabase/types";
import { aMinutos, rangosSeSolapan } from "@/lib/utils/horario";
import type { CitaEstado } from "@/types/api";

import { assertNoError, assertRows, assertSingle, type Paginado, type RangoPaginado } from "@/infrastructure/persistence/shared";

/** Optional filters accepted by {@link CitaRepository.listar}. */
export interface FiltroCitas {
  /** PostgREST window. `null` bounds disable pagination. */
  rango?: RangoPaginado;
  /** Restrict to a single appointment state. */
  estado?: CitaEstado;
  /**
   * Restrict to appointments of these vehicles - the "my appointments" filter
   * used by `GET /api/mis-citas`.
   *
   * An EMPTY array is a meaningful input ("this customer owns no vehicles") and
   * is answered without touching the database: PostgREST renders `in.()` as an
   * invalid empty list, so the guard is required, not an optimisation. The same
   * guard exists in `ClienteRepository.obtenerConHistorial`.
   */
  idsVehiculo?: number[];
  /**
   * Restrict to a single calendar day (`YYYY-MM-DD`) - the date half of the
   * admin search box. Exact match, not a range: the caller picks a day.
   */
  fecha?: string;
}

/** Appointment with the vehicle it belongs to and the vehicle's owner. */
import type { CitaConVehiculo } from "@/cita/domain/entities/cita";

export type { CitaConVehiculo } from "@/cita/domain/entities/cita";

/**
 * Same join as {@link CitaConVehiculo}, but the related rows are OPTIONAL.
 *
 * WHY NULLS ARE ALLOWED: this shape feeds an ADVISORY warning ("these
 * appointments stay inside the range"). An orphan row - a vehicle or owner
 * deleted under the appointment - must still be reported, because hiding it
 * would hide a real customer. The strict `CitaConVehiculo` is right where a
 * broken chain means 404; here it means "show the hours, say the vehicle is
 * unknown".
 */
export interface CitaConVehiculoOpcional {
  cita: CitaMecanicaRow;
  vehiculo: VehiculoRow | null;
  cliente: ClienteRow | null;
}

export class CitaRepository {
  /** Page of appointments, newest date first, filtered optionally by state. */
  async listar(filtro: FiltroCitas = {}): Promise<Paginado<CitaMecanicaRow>> {
    const supabase = getSupabaseAdmin();

    // "No vehicles" is an empty result set, not a query: see `FiltroCitas`.
    if (filtro.idsVehiculo !== undefined && filtro.idsVehiculo.length === 0) {
      return { data: [], total: 0 };
    }

    let query = supabase
      .from("cita_mecanica")
      .select("*", { count: "exact" })
      .order("fecha", { ascending: false })
      .order("id", { ascending: true });

    if (filtro.estado !== undefined) {
      query = query.eq("estado", filtro.estado);
    }

    if (filtro.idsVehiculo !== undefined) {
      query = query.in("id_vehiculo", filtro.idsVehiculo);
    }

    if (filtro.fecha !== undefined) {
      query = query.eq("fecha", filtro.fecha);
    }

    if (filtro.rango !== undefined && filtro.rango.from !== null && filtro.rango.to !== null) {
      query = query.range(filtro.rango.from, filtro.rango.to);
    }

    const { data, count, error } = await query;

    return { data: assertRows({ data, error }), total: count ?? 0 };
  }

  /**
   * Cancels every still-PROGRAMADA appointment whose start time is at or before
   * the given cutoff, and returns the rows it cancelled.
   *
   * WHY AN UPDATE AND NOT A READ-TIME ILLUSION
   * "Late by more than an hour means cancelled" has to FREE THE SLOT, and the
   * slot is occupied by `estado != 'CANCELADA'` (see {@link listarActivasEnRango}).
   * Reporting a derived state without persisting it would keep the slot blocked
   * forever, so the state is written.
   *
   * TWO STATEMENTS, NOT ONE
   * `fecha` and `hora` are a DATE and a TIME, not a timestamp: there is no
   * column to compare against "now minus one hour" directly. The first UPDATE
   * takes every earlier DAY; the second takes the same day up to the cutoff
   * TIME. Splitting them keeps the comparison a plain column/constant one, with
   * the cutoff computed in Bolivia local time by the caller.
   *
   * IDEMPOTENT: the `estado = 'PROGRAMADA'` filter means a second call - two
   * requests sweeping at once, or a retried request - matches nothing. ATENDIDA
   * appointments are never touched: work already started is not "no-show".
   *
   * @param corteFecha `YYYY-MM-DD` in Bolivia local time.
   * @param corteHora  `HH:mm` in Bolivia local time.
   */
  async cancelarVencidas(corteFecha: string, corteHora: string): Promise<CitaMecanicaRow[]> {
    const supabase = getSupabaseAdmin();

    const [diasAnteriores, mismoDia] = await Promise.all([
      supabase
        .from("cita_mecanica")
        .update({ estado: "CANCELADA" })
        .eq("estado", "PROGRAMADA")
        .lt("fecha", corteFecha)
        .select("*"),
      supabase
        .from("cita_mecanica")
        .update({ estado: "CANCELADA" })
        .eq("estado", "PROGRAMADA")
        .eq("fecha", corteFecha)
        .lte("hora", corteHora)
        .select("*"),
    ]);

    return [...assertRows(diasAnteriores), ...assertRows(mismoDia)];
  }

  /** Single appointment by id, or `null` when it does not exist. */
  async obtenerPorId(id: number): Promise<CitaMecanicaRow | null> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("cita_mecanica")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    return assertNoError({ data, error });
  }

  /** Persists an appointment and returns the stored row. */
  async crear(data: CitaMecanicaInsert): Promise<CitaMecanicaRow> {
    const supabase = getSupabaseAdmin();

    const { data: row, error } = await supabase
      .from("cita_mecanica")
      .insert(data)
      .select("*")
      .single();

    return assertSingle({ data: row, error });
  }

  /** Updates an appointment. Returns `null` when the id does not exist. */
  async actualizar(id: number, data: CitaMecanicaUpdate): Promise<CitaMecanicaRow | null> {
    const supabase = getSupabaseAdmin();

    const { data: row, error } = await supabase
      .from("cita_mecanica")
      .update(data)
      .eq("id", id)
      .select("*")
      .maybeSingle();

    return assertNoError({ data: row, error });
  }

  /**
   * State transition only.
   *
   * A dedicated method because the state change is the one update a client is
   * most likely to issue on its own (PATCH /citas/:id/estado), and it keeps the
   * generic `actualizar` payload from being the place where an invalid state
   * sneaks in.
   */
  async cambiarEstado(id: number, estado: CitaEstado): Promise<CitaMecanicaRow | null> {
    const supabase = getSupabaseAdmin();

    const { data: row, error } = await supabase
      .from("cita_mecanica")
      .update({ estado })
      .eq("id", id)
      .select("*")
      .maybeSingle();

    return assertNoError({ data: row, error });
  }

  /**
   * Stamps `confirmada_en` on a still-PROGRAMADA, not-yet-confirmed appointment.
   *
   * The two extra filters are the concurrency guard: a double tap, a retried
   * request or the admin confirming by phone at the same time cannot overwrite
   * the first timestamp, and a cancelled/attended row is never confirmed. The
   * conditional `UPDATE` is what makes "confirm" idempotent without a
   * read-modify-write race.
   *
   * Returns `null` when no row matched, so the service keeps owning the 404 /
   * 409 decision instead of the repository inventing one.
   */
  async confirmar(id: number): Promise<CitaMecanicaRow | null> {
    const supabase = getSupabaseAdmin();

    const { data: row, error } = await supabase
      .from("cita_mecanica")
      .update({ confirmada_en: new Date().toISOString() })
      .eq("id", id)
      .eq("estado", "PROGRAMADA")
      .is("confirmada_en", null)
      .select("*")
      .maybeSingle();

    return assertNoError({ data: row, error });
  }

  /** Hard delete. Returns `false` when no row matched. */
  async eliminar(id: number): Promise<boolean> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase.from("cita_mecanica").delete().eq("id", id).select("id");

    return assertRows({ data, error }).length > 0;
  }

  /** Total number of appointments, optionally restricted to a single state. */
  async contar(estado?: CitaEstado): Promise<number> {
    const supabase = getSupabaseAdmin();

    let query = supabase.from("cita_mecanica").select("*", { count: "exact", head: true });

    if (estado !== undefined) {
      query = query.eq("estado", estado);
    }

    const { count, error } = await query;

    return assertNoError({ data: count, error }) ?? 0;
  }

  /**
   * Every scheduled appointment, unpaged, for the admin alert counters.
   *
   * The alert windows are minute-level ranges over a DATE and a TIME column,
   * which PostgREST cannot compare against "now" without an RPC. Fetching the
   * small PROGRAMADA set and filtering instants in the service keeps one query
   * and one source of truth for the workshop clock.
   */
  async listarProgramadas(): Promise<CitaMecanicaRow[]> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("cita_mecanica")
      .select("*")
      .eq("estado", "PROGRAMADA");

    return assertRows({ data, error });
  }

  /**
   * Ordinal 1-based de una cita: cuantas citas existen con `id <= id`.
   *
   * Se usa para el codigo legible del comprobante (`CITA-001`, `CITA-002`, ...)
   * de modo que la primera cita sea `CITA-001`, sin depender de que el id de la
   * tabla arranque en 1 (puede haber ids consumidos por citas de prueba o
   * borradas). No es una secuencia persistida: si se borra una cita anterior,
   * los numeros posteriores se corren.
   */
  async contarHasta(id: number): Promise<number> {
    const supabase = getSupabaseAdmin();

    const { count, error } = await supabase
      .from("cita_mecanica")
      .select("*", { count: "exact", head: true })
      .lte("id", id);

    return assertNoError({ data: count, error }) ?? 0;
  }

  /**
   * Active appointments of one day whose slot overlaps `[horaInicio, horaFin)`.
   *
   * APPROACH - fetch the whole day and filter in memory, ON PURPOSE.
   * PostgREST cannot express the overlap predicate
   * `hora < fin AND hora + duracion_minutos * interval '1 minute' > inicio`:
   * there is no interval arithmetic in the filter language, and an `.or()`
   * shortcut (`hora.lt.fin,hora.gte.inicio`) would still miss the appointments
   * that START before `horaInicio` but run past it - those are exactly the
   * dangerous ones. One `fecha = ? AND estado != 'CANCELADA'` query plus an
   * in-memory half-open range test (see `rangosSeSolapan`) is therefore the
   * only formulation that is correct without an RPC, and the volume per day is
   * tiny: the workshop books hourly, so a day holds a few rows at most.
   *
   * Rows with `hora IS NULL` have no slot to occupy and are skipped.
   *
   * @param excluirCitaId Appointment to ignore, so an update does not collide
   *                      with itself.
   */
  async listarActivasEnRango(
    fecha: string,
    horaInicio: string,
    horaFin: string,
    excluirCitaId?: number
  ): Promise<CitaMecanicaRow[]> {
    const supabase = getSupabaseAdmin();

    let query = supabase
      .from("cita_mecanica")
      .select("*")
      .eq("fecha", fecha)
      .neq("estado", "CANCELADA")
      .order("hora", { ascending: true });

    if (excluirCitaId !== undefined) {
      query = query.neq("id", excluirCitaId);
    }

    const { data, error } = await query;

    const inicio = aMinutos(horaInicio);
    const fin = aMinutos(horaFin);

    return assertRows({ data, error }).filter((cita) => {
      if (cita.hora === null) {
        return false;
      }

      const inicioCita = aMinutos(cita.hora);

      return rangosSeSolapan(inicioCita, inicioCita + cita.duracion_minutos, inicio, fin);
    });
  }

  /**
   * Active appointments of one day overlapping a range, with vehicle and owner.
   *
   * THREE QUERIES, NOT N+1: the day's appointments, then the vehicles they
   * reference, then those vehicles' owners - both follow-ups fetched in bulk
   * with `.in()`. A day holds a handful of rows, so this is cheap, and a range
   * with eight appointments still costs three round trips instead of sixteen.
   *
   * Appointment rows are always returned: a missing vehicle or owner leaves
   * the corresponding field `null` instead of dropping the row (see
   * {@link CitaConVehiculoOpcional}).
   */
  async listarActivasEnRangoConVehiculo(
    fecha: string,
    horaInicio: string,
    horaFin: string
  ): Promise<CitaConVehiculoOpcional[]> {
    const citas = await this.listarActivasEnRango(fecha, horaInicio, horaFin);

    if (citas.length === 0) {
      return [];
    }

    const supabase = getSupabaseAdmin();

    const idsVehiculo = Array.from(new Set(citas.map((cita) => cita.id_vehiculo)));

    const { data: vehiculosData, error: vehiculosError } = await supabase
      .from("vehiculo")
      .select("*")
      .in("id", idsVehiculo);

    const vehiculos = assertRows({ data: vehiculosData, error: vehiculosError });
    const mapaVehiculos = new Map(vehiculos.map((vehiculo) => [vehiculo.id, vehiculo]));

    const idsCliente = Array.from(new Set(vehiculos.map((vehiculo) => vehiculo.id_cliente)));
    let mapaClientes = new Map<number, ClienteRow>();

    if (idsCliente.length > 0) {
      const { data: clientesData, error: clientesError } = await supabase
        .from("cliente")
        .select("*")
        .in("id", idsCliente);

      mapaClientes = new Map(
        assertRows({ data: clientesData, error: clientesError }).map((cliente) => [cliente.id, cliente])
      );
    }

    return citas.map((cita) => {
      const vehiculo = mapaVehiculos.get(cita.id_vehiculo) ?? null;
      const cliente = vehiculo ? mapaClientes.get(vehiculo.id_cliente) ?? null : null;

      return { cita, vehiculo, cliente };
    });
  }

  /**
   * Appointment joined with its vehicle and the vehicle's owner.
   *
   * Returns `null` when the appointment is missing, or when the chain is
   * incomplete (orphan vehicle / orphan owner): a dangling row would otherwise
   * be reported as a 500, when it is really a 404 as far as the client is
   * concerned.
   */
  async obtenerConVehiculo(id: number): Promise<CitaConVehiculo | null> {
    const supabase = getSupabaseAdmin();

    const cita = await this.obtenerPorId(id);

    if (cita === null) {
      return null;
    }

    const { data: vehiculoData, error: vehiculoError } = await supabase
      .from("vehiculo")
      .select("*")
      .eq("id", cita.id_vehiculo)
      .maybeSingle();

    const vehiculo = assertNoError({ data: vehiculoData, error: vehiculoError });

    if (vehiculo === null) {
      return null;
    }

    const { data: clienteData, error: clienteError } = await supabase
      .from("cliente")
      .select("*")
      .eq("id", vehiculo.id_cliente)
      .maybeSingle();

    const cliente = assertNoError({ data: clienteData, error: clienteError });

    if (cliente === null) {
      return null;
    }

    return { cita, vehiculo, cliente };
  }
}
