/**
 * Business rules for `cita_mecanica`.
 *
 * The closed set of states lives in `types/api.ts` (`CITA_ESTADOS`); this service
 * only decides who may use it and how a bad value is reported.
 *
 * ATTENDING GENERATES THE WORK ORDER: the transition to ATENDIDA creates the
 * matching `servicio_mecanico` row, exactly once (see
 * {@link asegurarOrdenDeServicio}). Before this rule the appointment list and
 * the "Órdenes de servicio" list were unrelated, so the mechanic had to retype
 * the same job by hand after attending it.
 *
 * The other half of the contract is the AGENDA: an appointment occupies the
 * slot `[hora, hora + duracion_minutos)` of its `fecha`, so `crear` and
 * `actualizar` reject double bookings (409 `HORARIO_OCUPADO`) and slots inside
 * a mechanic's blocked range (409 `HORARIO_BLOQUEADO`), and `disponibilidad`
 * computes the day's free slots from the very same overlap rule.
 */
import { CancelarCitasVencidas, ConfirmarCita, ConsultarAlertas } from "@/cita/application/use-cases/agenda-citas";
import type { CitaRepositoryPort, LecturaVehiculosPort, OrdenServicioPort } from "@/cita/domain/ports/cita";
import type { LecturaBloqueosPort } from "@/horario-bloqueado/domain/ports/horario-bloqueado";
import { SupabaseBloqueosParaCita, SupabaseCitaRepository, SupabaseServiciosParaCita, SupabaseVehiculosParaCita } from "@/cita/infrastructure/repositories/supabase-cita.adapter";
import { ApiError, ERROR_CODES } from "@/infrastructure/core/errors/api-error";
import type { CitaConVehiculo } from "@/infrastructure/persistence";
import type { Paginado } from "@/infrastructure/persistence";
import type { CitaMecanicaRow } from "@/infrastructure/core/supabase/types";
import {
  DIA_DOMINGO,
  DIA_SABADO,
  FRANJA_MINUTOS,
  HORA_APERTURA,
  HORA_CIERRE,
  HORA_CIERRE_SABADO,
  HORARIO_HELP,
  MESES_VENTANA_RESERVA,
} from "@/infrastructure/core/config/horario";
import { aMinutos, esFechaReal, formatoHora, rangosSeSolapan } from "@/infrastructure/helpers/utils/horario";
import type { PaginationParams } from "@/infrastructure/helpers/utils/pagination";
import { CITA_ESTADOS, type CitaEstado } from "@/types/api";
import {
  CitaMecanicaCreateSchema,
  CitaMecanicaUpdateSchema,
  type CitaMecanicaCreateInput,
  type CitaMecanicaUpdateInput,
} from "@/infrastructure/helpers/validations";

/** Port aliases shared by the service, its adapters and contract doubles. */
export type CitaPuerto = CitaRepositoryPort;
export type VehiculosPuerto = LecturaVehiculosPort;
export type BloqueosPuerto = LecturaBloqueosPort;
export type ServiciosPuerto = OrdenServicioPort;

/** A state value received from a client, before validation. */
export type EstadoCitaEntrada = string | null | undefined;

/** One hourly slot of {@link DisponibilidadDia}. */
export interface FranjaDisponibilidad {
  /** Slot start, `HH:MM` (never the `HH:MM:SS` PostgREST returns). */
  hora: string;
  disponible: boolean;
  /** Why the slot is taken; present only when `disponible` is false. */
  motivo?: "reservada" | "bloqueada" | "pasada";
}

/** Free-slot map for one day, the payload of `GET /api/citas/disponibilidad`. */
export interface DisponibilidadDia {
  /** `YYYY-MM-DD`, as requested. */
  fecha: string;
  franjas: FranjaDisponibilidad[];
}

/** Global counters behind `GET /api/citas/alertas`, used by the admin banner. */
export interface AlertasCitas {
  /** Starts already reached but still inside the one-hour grace period. */
  horaPasando: number;
  /** Starts in the future, within the 24-hour notice window. */
  proximas: number;
}

/**
 * Adds minutes to an `HH:MM` clock time.
 *
 * Module-level helper on purpose: it is pure, reusable by every method below,
 * and never touches `this`.
 *
 * A result of exactly `24:00` (a range ending AT midnight) is legal and is the
 * marker Postgres also accepts as `time '24:00'`. Crossing midnight (e.g. a
 * 23:30 + 60-minute slot) is rejected instead of being wrapped: the workshop
 * closes at `HORA_CIERRE` (18:00), so reaching that branch means the input
 * bypassed the schema and deserves a 400 rather than a silently shifted slot.
 *
 * @throws {ApiError} 400 "Franja fuera del horario de atención" when the slot
 *   would end after midnight.
 */
function sumarMinutos(hora: string, minutos: number): string {
  const total = aMinutos(hora) + minutos;

  if (total > 24 * 60) {
    throw ApiError.badRequest("Franja fuera del horario de atención", [
      `La franja que empieza a las ${hora} y dura ${horasTexto(minutos)} terminaría al día siguiente.`,
    ]);
  }

  return formatoHora(total);
}

/**
 * Minutes -> human hours for user-facing messages: 60 -> "1 hora",
 * 120 -> "2 horas", 90 -> "1.5 horas". The API still speaks minutes; only the
 * Spanish text the end user reads switches to hours.
 */
function horasTexto(minutos: number): string {
  const horas = minutos / 60;
  const texto = Number.isInteger(horas) ? String(horas) : horas.toFixed(1);
  return `${texto} ${horas === 1 ? "hora" : "horas"}`;
}

/**
 * Current date/time in Bolivia (UTC-4, no DST), matching the workshop's location.
 * Used for overdue-appointment enforcement on the server (Cloudflare Workers run UTC).
 *
 * `minutos` shifts the instant (negative = earlier). It exists so the one-hour
 * tolerance and "now" are derived from the SAME clock: recomputing the delay in
 * another helper is how the two drift and a cita gets cancelled an hour early
 * or late at midnight.
 */
function ahoraEnBoliviaConDesfase(minutos: number): { fecha: string; hora: string } {
  const ms = Date.now() - 4 * 60 * 60 * 1000 + minutos * 60 * 1000;
  const d = new Date(ms);
  const pad = (n: number): string => String(n).padStart(2, "0");
  return {
    fecha: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    hora: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
  };
}

function ahoraEnBolivia(): { fecha: string; hora: string } {
  return ahoraEnBoliviaConDesfase(0);
}

/**
 * How late a PROGRAMADA appointment may be before it cancels itself.
 *
 * The workshop's rule (owner's words): the client gets one hour of grace from
 * the scheduled hour. At 14:00 the cita is "late"; by 15:00 it is cancelled and
 * the slot is free for someone else. It is measured from the START, not from
 * the end of `duracion_minutos`, so a two-hour job that never started does not
 * hold the agenda hostage for three hours.
 */
const MINUTOS_TOLERANCIA_RETRASO = 60;

/**
 * Lead time above which a new appointment is born PENDING of confirmation.
 *
 * The owner's rule: booked more than 24 hours ahead means the customer still
 * has to confirm; booked 24 hours ahead or less (including "today in the
 * afternoon") is confirmed by the act of booking itself. The deadline is the
 * START minus these hours, never the end: a two-hour job is confirmed by when
 * it begins.
 *
 * Missing the deadline cancels NOTHING. The appointment stays PROGRAMADA and
 * keeps its slot; the panel derives "overdue" from `confirmada_en IS NULL`.
 */
const HORAS_MINIMAS_CONFIRMACION = 24;

/** Lead time for the client's "your appointment is near" notice. */
const HORAS_AVISO_CITA = 24;

/**
 * Milliseconds from "now" until the appointment start, in Bolivia local time.
 *
 * `fecha`/`hora` are a DATE and a TIME, not a timestamp, so the only way to
 * compare them against "now" is to rebuild the instant. The workshop clock is
 * UTC-4 with no DST, which means the local wall time plus four hours is exactly
 * the UTC instant. Keeping the comparison in `Date.now()` (the same clock
 * {@link ahoraEnBolivia} subtracts from) makes this independent of the host
 * timezone: Cloudflare Workers run UTC, the workshop does not.
 *
 * Returns `null` when the appointment has no schedule to compare against.
 */
function milisegundosHastaInicio(fecha: string | null, hora: string | null): number | null {
  if (fecha === null || hora === null) {
    return null;
  }

  const [anio, mes, dia] = fecha.split("-").map((n) => Number.parseInt(n, 10));
  const minutos = aMinutos(hora);
  const inicioUtc = Date.UTC(anio, mes - 1, dia, 0, minutos + 4 * 60);

  return inicioUtc - Date.now();
}

/**
 * Appointment start on the workshop's wall-clock axis (UTC milliseconds).
 *
 * Both this value and the "now" built from `ahoraEnBoliviaConDesfase` use local
 * calendar components on a UTC axis, so the subtraction is the schedule gap in
 * minutes without depending on the runtime timezone.
 */
function inicioEnRelojTaller(fecha: string, hora: string): number {
  const [anio, mes, dia] = fecha.split("-").map((n) => Number.parseInt(n, 10));

  return Date.UTC(anio, mes - 1, dia, 0, aMinutos(hora));
}

/** 409 - a cancelled appointment cannot be confirmed. */
function errorCitaCancelada(): ApiError {
  return new ApiError("La cita ya está cancelada", 409, ERROR_CODES.CITA_CANCELADA, [
    "No se puede confirmar una cita cancelada. Reservá un nuevo horario.",
  ]);
}

/** 409 - an attended appointment has already happened. */
function errorCitaYaAtendida(): ApiError {
  return new ApiError("La cita ya fue atendida", 409, ERROR_CODES.CITA_YA_ATENDIDA, [
    "La cita ya figura como atendida; no hace falta confirmarla.",
  ]);
}

/** 409 - an appointment dated after today cannot be attended yet. */
function errorCitaFechaFutura(fecha: string): ApiError {
  const hoy = hoyBoliviaISO();
  return ApiError.conflict("No se puede atender una cita con fecha futura", [
    `La cita tiene fecha ${fecha}.`,
    `Hoy en el taller es ${hoy}: se puede atender desde el día de la cita.`,
  ]);
}

/** Date-only guard: the appointment's own date is already attendable. */
function asegurarFechaAtendible(fecha: string | null): void {
  const diaCita = fecha === null ? null : String(fecha).slice(0, 10);

  if (diaCita !== null && diaCita > hoyBoliviaISO()) {
    throw errorCitaFechaFutura(diaCita);
  }
}

/** True when a PROGRAMADA appointment's start time has been reached/passed. */
function citaInicioPasado(fecha: string | null, hora: string | null): boolean {
  if (fecha === null || hora === null) return false;
  const ahora = ahoraEnBolivia();
  const h = hora.slice(0, 5);
  return fecha < ahora.fecha || (fecha === ahora.fecha && h <= ahora.hora);
}

/** Bolivia local date as YYYY-MM-DD. */
function hoyBoliviaISO(): string {
  return ahoraEnBolivia().fecha;
}

/** Day of week for a YYYY-MM-DD calendar date (0=Sun..6=Sat). */
function diaSemana(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map((n) => Number.parseInt(n, 10));
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Effective workshop closing time for a given date (Sat closes earlier). */
function horaCierreDelDia(isoDate: string): string {
  return diaSemana(isoDate) === DIA_SABADO ? HORA_CIERRE_SABADO : HORA_CIERRE;
}

/** Add calendar months to YYYY-MM-DD, clamping day to month end when needed. */
function agregarMeses(isoDate: string, meses: number): string {
  const [y, m, d] = isoDate.split("-").map((n) => Number.parseInt(n, 10));
  const base = new Date(Date.UTC(y, m - 1 + meses, 1));
  const ultimo = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
  const dia = Math.min(d, ultimo);
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${base.getUTCFullYear()}-${pad(base.getUTCMonth() + 1)}-${pad(dia)}`;
}

function compararFecha(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function siguienteDia(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** End-user facing summary for a specific day. */
function horarioHelpDelDia(isoDate: string): string {
  if (diaSemana(isoDate) === DIA_SABADO) {
    return "Los sábados el taller atiende de 09:00 a 14:00; los turnos pueden empezar hasta las 13:00.";
  }
  return HORARIO_HELP;
}

/**
 * Rejects a slot that does not fit inside the workshop's opening hours for the
 * given day (Mon–Fri until HORA_CIERRE, Sat until HORA_CIERRE_SABADO).
 *
 * The whole range must sit INSIDE `[HORA_APERTURA, cierreDelDia]`. A slot that
 * merely STARTS inside but ends after closing is rejected too.
 *
 * @throws {ApiError} 400 "Franja fuera del horario de atención".
 */
function asegurarDentroDelHorario(hora: string, fin: string, fecha: string): void {
  const inicioMin = aMinutos(hora);
  const finMin = aMinutos(fin);
  const aperturaMin = aMinutos(HORA_APERTURA);
  const cierreMin = aMinutos(horaCierreDelDia(fecha));

  if (inicioMin < aperturaMin || finMin > cierreMin) {
    throw ApiError.badRequest("Franja fuera del horario de atención", [
      horarioHelpDelDia(fecha),
      `Franja solicitada: ${hora} a ${fin}.`,
    ]);
  }
}

export class CitaService {
  private readonly citas: CitaPuerto;
  private readonly vehiculos: VehiculosPuerto;
  private readonly bloqueos: BloqueosPuerto;
  private readonly servicios: ServiciosPuerto;
  private readonly barrido: CancelarCitasVencidas;
  private readonly consultarAlertas: ConsultarAlertas;
  private readonly confirmarCita: ConfirmarCita;

  constructor(
    citas: CitaPuerto = new SupabaseCitaRepository(),
    vehiculos: VehiculosPuerto = new SupabaseVehiculosParaCita(),
    bloqueos: BloqueosPuerto = new SupabaseBloqueosParaCita(),
    servicios: ServiciosPuerto = new SupabaseServiciosParaCita()
  ) {
    this.citas = citas;
    this.vehiculos = vehiculos;
    this.bloqueos = bloqueos;
    this.servicios = servicios;
    this.barrido = new CancelarCitasVencidas(citas);
    this.consultarAlertas = new ConsultarAlertas(citas);
    this.confirmarCita = new ConfirmarCita(citas);
  }

  /**
   * Time an appointment actually holds on the agenda, in minutes.
   *
   * `duracion_minutos` is the slot the client booked; `tiempo_trabajo` is the
   * hours the mechanic later wrote on the work order. The larger of the two
   * wins, so a lengthened job blocks NEW bookings without mutating either row.
   */
  private duracionOcupada(cita: CitaMecanicaRow, mapaTiempos: Map<number, number>): number {
    return Math.max(cita.duracion_minutos, Math.round((mapaTiempos.get(cita.id) ?? 0) * 60));
  }

  /**
   * Bulk real-time lookup with a guard for injected doubles written before
   * `listarTiemposPorCitas` existed: no method means no extra occupied time.
   */
  private async tiemposPorCitas(idsCita: number[]): Promise<Map<number, number>> {
    if (idsCita.length === 0 || typeof this.servicios.listarTiemposPorCitas !== "function") {
      return new Map();
    }

    return this.servicios.listarTiemposPorCitas(idsCita);
  }

  /**
   * Cancels the appointments that already blew past the one-hour grace period
   * and returns the affected rows.
   *
   * WHERE IT IS CALLED FROM
   * Every read or write that can be affected by a stale PROGRAMADA row sweeps
   * first: the admin list, the customer list, the dashboard counter, the
   * availability grid and both booking paths. There is no cron in this project,
   * so "automatic" is enforced lazily but deterministically: the state is
   * corrected before it is ever read, and the first request after the deadline
   * is the one that frees the slot. That is enough because the ONLY effects of
   * a stale cita - a blocked slot and a wrong badge - are exactly the things
   * those endpoints answer.
   *
   * Source of truth for the rule is `MINUTOS_TOLERANCIA_RETRASO`; the caller
   * never passes a cutoff, so the tolerance cannot drift between endpoints.
   */
  async cancelarVencidas(): Promise<CitaMecanicaRow[]> {
    const corte = ahoraEnBoliviaConDesfase(-MINUTOS_TOLERANCIA_RETRASO);

    return this.barrido.ejecutar(corte.fecha, corte.hora);
  }

  /**
   * Page of appointments, optionally filtered by state, plate and/or date.
   *
   * `buscar` is a partial plate. It is resolved to vehicle ids FIRST and then
   * handed to `FiltroCitas.idsVehiculo`, which is the filter the "my
   * appointments" path already uses - so the search reuses the query logic
   * instead of growing a second one.
   *
   * A plate that matches NOTHING resolves to an empty id list, and
   * `CitaRepository.listar` answers that without touching the database. That is
   * the same guard the empty-vehicles case uses, and it is what makes "no
   * vehicle has this plate" return zero appointments instead of every
   * appointment.
   */
  async listar(
    paginacion: PaginationParams,
    estado?: CitaEstado,
    buscar?: string,
    fecha?: string
  ): Promise<Paginado<CitaMecanicaRow> & { canceladasAutomaticamente: number }> {
    const canceladas = await this.cancelarVencidas();
    const termino = buscar?.trim();

    let idsVehiculo: number[] | undefined;

    if (termino !== undefined && termino.length > 0) {
      idsVehiculo = await this.vehiculos.idsPorPlacaParcial(termino);
    }

    const pagina = await this.citas.listar({
      rango: { from: paginacion.from, to: paginacion.to },
      ...(estado !== undefined ? { estado } : {}),
      ...(idsVehiculo !== undefined ? { idsVehiculo } : {}),
      ...(fecha !== undefined ? { fecha } : {}),
    });

    // Reported separately (not merged into `data`) so the panel can tell the
    // admin WHY a cita it did not touch now says CANCELADA.
    return { ...pagina, canceladasAutomaticamente: canceladas.length };
  }

  /**
   * Global appointment alert counters for the admin panel - no pagination.
   *
   * The lazy sweep runs first, like every other read, so a row that blew past
   * the grace period is CANCELADA before it can be counted. The two windows are
   * then measured on the workshop clock: `[start, start + 1h)` for "hora
   * pasando" and `(now, now + 24h]` for the client's pre-appointment notice.
   */
  async alertas(): Promise<AlertasCitas> {
    await this.cancelarVencidas();

    const programadas = await this.consultarAlertas.programadas();
    const ahora = ahoraEnBoliviaConDesfase(0);
    const ahoraUtc = inicioEnRelojTaller(ahora.fecha, ahora.hora);
    const toleranciaMs = MINUTOS_TOLERANCIA_RETRASO * 60_000;
    const avisoMs = HORAS_AVISO_CITA * 60 * 60_000;

    return programadas.reduce<AlertasCitas>(
      (conteo, cita) => {
        if (cita.estado !== "PROGRAMADA" || cita.fecha === null || cita.hora === null) {
          return conteo;
        }

        const minutosHastaInicio = inicioEnRelojTaller(cita.fecha, cita.hora) - ahoraUtc;
        if (minutosHastaInicio <= 0 && minutosHastaInicio > -toleranciaMs) {
          conteo.horaPasando++;
        } else if (minutosHastaInicio > 0 && minutosHastaInicio <= avisoMs) {
          conteo.proximas++;
        }

        return conteo;
      },
      { horaPasando: 0, proximas: 0 }
    );
  }

  // -------------------------------------------------------------------------
  // Self-service ("mi-*") operations for the CLIENTE role.
  //
  // `idCliente` always comes from the JWT (`requireClienteActual`), never from
  // the path or the body, so an appointment can only ever be listed, created,
  // read, edited or deleted under the caller's own vehicles. Ownership is
  // resolved through `cita_mecanica.id_vehiculo -> vehiculo.id_cliente` because
  // an appointment has no `id_cliente` column of its own.
  //
  // A cita that exists but belongs to another customer is reported exactly like
  // one that does not exist (404 "Cita no encontrada"): a single message for
  // both cases is what keeps these endpoints from becoming an oracle that maps
  // appointment ids to accounts.
  // -------------------------------------------------------------------------

  /**
   * Page of the caller's own appointments - `GET /api/mis-citas`.
   *
   * Two queries, then pagination done BY THE DATABASE: the customer's vehicle
   * ids are resolved first and handed to `CitaRepository.listar` as an
   * `id_vehiculo IN (...)` filter, which still applies `count: "exact"` and
   * `.range(...)`. Paging in memory would have been simpler to write but would
   * have made `meta.total` depend on how many rows happened to be fetched, and
   * `limit=0` would silently mean something different here than everywhere else.
   */
  async listarDeCliente(idCliente: number, paginacion: PaginationParams): Promise<Paginado<CitaMecanicaRow>> {
    await this.cancelarVencidas();
    const vehiculos = await this.vehiculos.obtenerPorCliente(idCliente);

    return this.citas.listar({
      rango: { from: paginacion.from, to: paginacion.to },
      idsVehiculo: vehiculos.map((vehiculo) => vehiculo.id),
    });
  }

  /**
   * Books an appointment for one of the caller's own vehicles -
   * `POST /api/mis-citas`.
   *
   * Ownership is checked BEFORE delegating to {@link crear}, so the slot rules
   * (double booking, blocked ranges) are evaluated exactly once, by the one
   * method that owns them. Re-implementing them here would be how the two paths
   * drift apart.
   *
   * @throws {ApiError} 400 on schema violation, 404 when `id_vehiculo` does not
   *   exist OR is not the caller's (same message), 409 for an occupied or
   *   blocked slot.
   */
  async crearParaCliente(idCliente: number, input: unknown): Promise<CitaMecanicaRow> {
    const data: CitaMecanicaCreateInput = CitaMecanicaCreateSchema.parse(input);

    const vehiculo = await this.vehiculos.obtenerPorId(data.id_vehiculo);

    if (vehiculo === null || vehiculo.id_cliente !== idCliente) {
      throw ApiError.notFound("Vehículo no encontrado", [
        `No existe un vehículo con el id ${data.id_vehiculo}.`,
      ]);
    }

    return this.crear(input);
  }

  /**
   * One of the caller's own appointments.
   *
   * @throws {ApiError} 404 when the appointment does not exist OR belongs to a
   *   different customer.
   */
  async obtenerDeCliente(idCliente: number, id: number): Promise<CitaMecanicaRow> {
    const cita = await this.obtener(id);

    const vehiculo = await this.vehiculos.obtenerPorId(cita.id_vehiculo);

    if (vehiculo === null || vehiculo.id_cliente !== idCliente) {
      throw ApiError.notFound("Cita no encontrada", [`No existe una cita con el id ${id}.`]);
    }

    return cita;
  }

  /**
   * Reschedules the caller's own appointment - `PATCH /api/mis-citas/[id]`.
   *
   * ONLY `fecha`, `hora`, `descripcion` and `duracion_minutos` are forwarded.
   * `estado` and `id_vehiculo` are rejected with a 400 rather than silently
   * dropped: the state machine belongs to the mechanic (`PUT /api/citas/[id]`)
   * and moving an appointment to another vehicle would bypass the ownership
   * check performed by {@link crearParaCliente}. A rejected field tells the
   * caller what happened; a dropped one just looks like a bug.
   *
   * `CitaService.actualizar` validates `id_vehiculo` only when the payload
   * carries one - so the whitelist below is also what keeps that check from
   * ever running on a value this route never intended to accept. The slot rules
   * run against the EFFECTIVE values (payload merged with the stored row) and
   * exclude this appointment from the conflict search, exactly like the admin
   * path.
   *
   * @throws {ApiError} 400 on schema violation or on a protected field, 404 when
   *   the appointment is not the caller's, 409 for an occupied or blocked slot.
   */
  async actualizarDeCliente(idCliente: number, id: number, input: unknown): Promise<CitaMecanicaRow> {
    const data: CitaMecanicaUpdateInput = CitaMecanicaUpdateSchema.parse(input);

    if (data.id_vehiculo !== undefined || data.estado !== undefined) {
      throw ApiError.badRequest("No puedes modificar ese campo desde tu cuenta", [
        "Solo puedes cambiar la fecha, la hora, la descripción y la duración de tu cita.",
      ]);
    }

    const actual = await this.obtenerDeCliente(idCliente, id);

    // Late-arrival: once the appointment start time has passed, the customer cannot
    // reschedule it to another/next hour. The admin decides whether to cancel it.
    const intentaReprogramar =
      data.fecha !== undefined || data.hora !== undefined || data.duracion_minutos !== undefined;
    if (actual.estado === "PROGRAMADA" && intentaReprogramar && citaInicioPasado(actual.fecha, actual.hora)) {
      throw ApiError.conflict(
        "Tu hora de cita ya está pasando",
        [
          "No podés cambiar tu cita para otra hora porque el horario ya pasó.",
          "Contactá al taller para reprogramar o cancelar tu cita.",
        ]
      );
    }

    return this.actualizar(id, {
      ...(data.fecha !== undefined ? { fecha: data.fecha } : {}),
      ...(data.hora !== undefined ? { hora: data.hora } : {}),
      ...(data.descripcion !== undefined ? { descripcion: data.descripcion } : {}),
      ...(data.duracion_minutos !== undefined ? { duracion_minutos: data.duracion_minutos } : {}),
    });
  }

  /**
   * Cancels out of the agenda entirely - `DELETE /api/mis-citas/[id]`.
   *
   * HARD delete, same as the admin path: `cita_mecanica` has no children, and
   * the customer explicitly asked to erase the record.
   *
   * @throws {ApiError} 404 when the appointment is not the caller's.
   */
  async eliminarDeCliente(idCliente: number, id: number): Promise<void> {
    await this.obtenerDeCliente(idCliente, id);

    await this.eliminar(id);
  }

  /**
   * One appointment by id.
   *
   * @throws {ApiError} 404 when the appointment does not exist.
   */
  async obtener(id: number): Promise<CitaMecanicaRow> {
    await this.cancelarVencidas();
    const cita = await this.citas.obtenerPorId(id);

    if (cita === null) {
      throw ApiError.notFound("Cita no encontrada", [`No existe una cita con el id ${id}.`]);
    }

    return cita;
  }

  /**
   * Creates an appointment.
   *
   * Rules enforced here, in order:
   *   1. The appointment must reference an existing vehicle, so the user gets a
   *      404 naming the vehicle instead of a generic FK error.
   *   2. SLOT RULES: the requested `[hora, hora + duracion)` range may not
   *      overlap another active appointment of the same day (409
   *      `HORARIO_OCUPADO`) nor a mechanic's blocked range (409
   *      `HORARIO_BLOQUEADO`). Both checks are skipped for an appointment
   *      created already `CANCELADA`: a cancelled slot occupies nothing.
   *
   * @throws {ApiError} 400 on schema violation, 404 for an unknown vehicle,
   *   409 for an occupied or blocked slot.
   */
  async crear(input: unknown): Promise<CitaMecanicaRow> {
    const data: CitaMecanicaCreateInput = CitaMecanicaCreateSchema.parse(input);

    // Before the slot check: a cita that timed out must free its hour first,
    // otherwise booking the next appointment on that slot fails with 409 for a
    // cita that no longer exists in any meaningful sense.
    await this.cancelarVencidas();

    await this.asegurarVehiculoExiste(data.id_vehiculo);

    // Resolved here (not in the schema) so the value actually persisted can be
    // reported and logged. `fecha`/`hora` are required by the schema, which is
    // what makes the slot check total instead of best-effort.
    const duracion = data.duracion_minutos ?? FRANJA_MINUTOS;

    // CONFIRMATION RULE: 24 hours or less of lead time - including a start that
    // already passed, only reachable when creating an already-CANCELADA row -
    // means the customer confirmed by booking. Further ahead is born PENDING:
    // the slot is held either way and a missed deadline cancels nothing.
    const restante = milisegundosHastaInicio(data.fecha, data.hora);
    const confirmadaEn =
      restante !== null && restante <= HORAS_MINIMAS_CONFIRMACION * 60 * 60 * 1000
        ? new Date().toISOString()
        : null;

    if (data.estado !== "CANCELADA") {
      await this.asegurarFranjaLibre(data.fecha, data.hora, duracion);
    }

    return this.citas.crear({
      id_vehiculo: data.id_vehiculo,
      fecha: data.fecha,
      hora: data.hora,
      descripcion: data.descripcion ?? null,
      // The schema already defaults this to PROGRAMADA, so the value is always
      // present and always a member of the closed set.
      estado: data.estado,
      duracion_minutos: duracion,
      confirmada_en: confirmadaEn,
    });
  }

  /**
   * Updates an appointment.
   *
   * A state sent through the generic update is validated exactly like a state
   * sent through `cambiarEstado`, so rule 5 cannot be bypassed by using
   * PUT /citas/:id instead of the dedicated transition endpoint.
   *
   * Whenever `fecha`, `hora` or `duracion_minutos` change, the SAME slot rules
   * as `crear` run against the EFFECTIVE values (payload merged with the stored
   * row), excluding the appointment itself from the conflict search - otherwise
   * every update would collide with the row it is updating.
   *
   * @throws {ApiError} 400 on schema violation or invalid state, 404 when the
   *   appointment or the target vehicle is missing, 409 for an occupied or
   *   blocked slot, or an attempt to attend a future-dated appointment.
   */
  async actualizar(id: number, input: unknown): Promise<CitaMecanicaRow> {
    const data: CitaMecanicaUpdateInput = CitaMecanicaUpdateSchema.parse(input);

    const actual = await this.obtener(id);

    if (data.id_vehiculo !== undefined) {
      await this.asegurarVehiculoExiste(data.id_vehiculo);
    }

    if (data.estado !== undefined) {
      this.validarEstado(data.estado);
    }

    if (data.estado === "ATENDIDA") {
      // The payload may move the appointment to today in the same request, so
      // validate the date that will actually be persisted, before any write.
      asegurarFechaAtendible(data.fecha ?? actual.fecha);
    }

    const cambiaFranja =
      data.fecha !== undefined || data.hora !== undefined || data.duracion_minutos !== undefined;

    if (cambiaFranja) {
      const fechaFinal = data.fecha ?? actual.fecha;
      const horaFinal = data.hora ?? actual.hora;
      const duracionFinal = data.duracion_minutos ?? actual.duracion_minutos;
      const estadoFinal = data.estado ?? actual.estado;

      // An appointment moved to CANCELADA occupies nothing after the update,
      // so there is no slot left to protect.
      if (estadoFinal !== "CANCELADA" && fechaFinal !== null && horaFinal !== null) {
        await this.asegurarFranjaLibre(fechaFinal, horaFinal, duracionFinal, id);
      }
    }

    const actualizado = await this.citas.actualizar(id, {
      ...(data.id_vehiculo !== undefined ? { id_vehiculo: data.id_vehiculo } : {}),
      ...(data.fecha !== undefined ? { fecha: data.fecha } : {}),
      ...(data.hora !== undefined ? { hora: data.hora } : {}),
      ...(data.descripcion !== undefined ? { descripcion: data.descripcion } : {}),
      ...(data.estado !== undefined ? { estado: data.estado } : {}),
      ...(data.duracion_minutos !== undefined ? { duracion_minutos: data.duracion_minutos } : {}),
    });

    if (actualizado === null) {
      throw ApiError.notFound("Cita no encontrada", [`No existe una cita con el id ${id}.`]);
    }

    // The generic update can also move the appointment to ATENDIDA, so the
    // service order is ensured here too: without this, PUT /citas/:id with
    // `{ estado: "ATENDIDA" }` would be a hole in the rule that the dedicated
    // transition endpoint closes.
    if (data.estado === "ATENDIDA") {
      await this.asegurarOrdenDeServicio(actualizado);
    }

    return actualizado;
  }

  /**
   * State transition.
   *
   * The state is validated against `CITA_ESTADOS` before the query runs, so an
   * unknown value is a 400 in Spanish rather than a 500 from a malformed enum
   * (`22P02`) or, worse, a row written with a bogus state.
   *
   * SIDE EFFECT: moving the appointment to ATENDIDA generates its service order
   * (see {@link asegurarOrdenDeServicio}), so "the mechanic attended it" and
   * "the work order exists" cannot drift apart.
   *
   * @throws {ApiError} 400 for a state outside the closed set, 404 when the
   *   appointment does not exist, 409 when attending a future-dated appointment.
   */
  async cambiarEstado(id: number, estado: EstadoCitaEntrada): Promise<CitaMecanicaRow> {
    const estadoValido = this.validarEstado(estado);

    const cita = await this.obtener(id);

    if (estadoValido === "ATENDIDA") {
      // Guard the transition before writing: an appointment dated after today
      // has not happened yet. Only the date matters; starting early is allowed.
      asegurarFechaAtendible(cita.fecha);
    }

    const actualizada = await this.citas.cambiarEstado(id, estadoValido);

    if (actualizada === null) {
      throw ApiError.notFound("Cita no encontrada", [`No existe una cita con el id ${id}.`]);
    }

    if (estadoValido === "ATENDIDA") {
      await this.asegurarOrdenDeServicio(actualizada);
    }

    return actualizada;
  }

  /**
   * The customer confirms attendance - `POST /api/mis-citas/[id]/confirmar`.
   *
   * Ownership is resolved first, through the same 404 as every self-service
   * read, so "not yours" stays indistinguishable from "does not exist".
   */
  async confirmarDeCliente(idCliente: number, id: number): Promise<CitaMecanicaRow> {
    await this.obtenerDeCliente(idCliente, id);

    return this.confirmar(id);
  }

  /**
   * Stamps the confirmation timestamp - `POST /api/citas/[id]/confirmar`.
   *
   * IDEMPOTENT: an already-confirmed row is returned untouched, so a double tap
   * or a retried request answers 200 with the original timestamp.
   *
   * The two 409s are terminal states: a cancelled appointment has nothing left
   * to confirm, and an attended one already happened. Neither ever clears the
   * timestamp, because confirmation only ADDS information.
   *
   * @throws {ApiError} 404 when the appointment does not exist, 409 when it is
   *   cancelled or already attended.
   */
  async confirmar(id: number): Promise<CitaMecanicaRow> {
    const cita = await this.obtener(id);

    if (cita.estado === "CANCELADA") {
      throw errorCitaCancelada();
    }

    if (cita.estado === "ATENDIDA") {
      throw errorCitaYaAtendida();
    }

    if (cita.confirmada_en !== null) {
      return cita;
    }

    const confirmada = await this.confirmarCita.ejecutar(id);

    if (confirmada !== null) {
      return confirmada;
    }

    // The conditional update matched nothing: the row changed between the read
    // above and the write (a concurrent confirmation, or the admin cancelling
    // it). Re-read instead of guessing, so the answer is the current state.
    const actual = await this.obtener(id);

    if (actual.confirmada_en !== null) {
      return actual;
    }

    if (actual.estado === "CANCELADA") {
      throw errorCitaCancelada();
    }

    if (actual.estado === "ATENDIDA") {
      throw errorCitaYaAtendida();
    }

    throw ApiError.conflict("No se pudo confirmar la cita", [
      "La cita cambió mientras se confirmaba. Intentá de nuevo.",
    ]);
  }

  /**
   * Deletes an appointment. HARD delete.
   *
   * `cita_mecanica` has no children, so a physical delete is safe: removing an
   * appointment cannot orphan a service order or a consumption. Rule 23 is
   * satisfied because the appointment itself is the historical record and the
   * user explicitly asked to erase it.
   *
   * @throws {ApiError} 404 when the appointment does not exist.
   */
  async eliminar(id: number): Promise<void> {
    await this.obtener(id);

    const eliminado = await this.citas.eliminar(id);

    if (!eliminado) {
      throw ApiError.notFound("Cita no encontrada", [`No existe una cita con el id ${id}.`]);
    }
  }

  /** One appointment together with its vehicle and the vehicle's owner. */
  async obtenerConVehiculo(id: number): Promise<CitaConVehiculo> {
    await this.cancelarVencidas();
    const detalle = await this.citas.obtenerConVehiculo(id);

    if (detalle === null) {
      throw ApiError.notFound("Cita no encontrada", [`No existe una cita con el id ${id}.`]);
    }

    return detalle;
  }

  /** Total number of appointments, optionally per state. */
  async contar(estado?: CitaEstado): Promise<number> {
    await this.cancelarVencidas();
    return this.citas.contar(estado);
  }

  /**
   * Free slots of one day, for `GET /api/citas/disponibilidad`.
   *
   * Respects Sunday (closed), Saturday closing at 14:00, Mon–Fri 09:00–18:00,
   * and the rolling booking window (1 month from today, extendable only when the
   * base window has no free cupos). A slot is taken when an active appointment or
   * a mechanic's block overlaps it.
   *
   * @throws {ApiError} 400 when the date is missing, malformed, impossible,
   *   closed (Sunday), or outside the allowed booking window.
   */
  async disponibilidad(fecha: string | null | undefined): Promise<DisponibilidadDia> {
    const fechaValidada = this.normalizarFecha(fecha);
    await this.asegurarFechaReservable(fechaValidada);

    // A slot held by a timed-out cita must read as free; otherwise the grid
    // offers fewer hours than the workshop actually has.
    await this.cancelarVencidas();

    const cierreDia = horaCierreDelDia(fechaValidada);
    const apertura = aMinutos(HORA_APERTURA);
    const cierre = aMinutos(cierreDia);

    const [citas, bloqueos] = await Promise.all([
      this.citas.listarActivasEnRango(fechaValidada, HORA_APERTURA, cierreDia),
      this.bloqueos.listarPorFecha(fechaValidada),
    ]);
    const mapaTiempos = await this.tiemposPorCitas(citas.map((cita) => cita.id));

    const franjas: FranjaDisponibilidad[] = [];
    const ahora = ahoraEnBolivia();
    const esHoy = fechaValidada === ahora.fecha;
    const minutoAhora = aMinutos(ahora.hora.slice(0, 5));

    for (let inicio = apertura; inicio < cierre; inicio += FRANJA_MINUTOS) {
      const fin = inicio + FRANJA_MINUTOS;
      if (fin > cierre) break;
      const hora = formatoHora(inicio);

      // Horas ya pasadas (hoy): no se pueden reservar turnos que ya iniciaron.
      if (esHoy && inicio <= minutoAhora) {
        franjas.push({ hora, disponible: false, motivo: "pasada" });
        continue;
      }

      const reservada = citas.some((cita) => {
        if (cita.hora === null) {
          return false;
        }

        const inicioCita = aMinutos(cita.hora);

        return rangosSeSolapan(
          inicioCita,
          inicioCita + this.duracionOcupada(cita, mapaTiempos),
          inicio,
          fin
        );
      });

      if (reservada) {
        franjas.push({ hora, disponible: false, motivo: "reservada" });
        continue;
      }

      const bloqueada = bloqueos.some((bloqueo) =>
        rangosSeSolapan(aMinutos(bloqueo.hora_inicio), aMinutos(bloqueo.hora_fin), inicio, fin)
      );

      if (bloqueada) {
        franjas.push({ hora, disponible: false, motivo: "bloqueada" });
        continue;
      }

      franjas.push({ hora, disponible: true });
    }

    return { fecha: fechaValidada, franjas };
  }

  /**
   * Creates the service order an attended appointment produces - ONCE.
   *
   * WHY IT LIVES HERE: "attending an appointment generates its work order" is a
   * rule of the APPOINTMENT, not of the order, so it belongs to the state
   * machine that owns ATENDIDA. Every caller of {@link cambiarEstado} - and of
   * {@link actualizar} when it sets the state - inherits it instead of having to
   * remember it.
   *
   * IDEMPOTENT BY CONSTRUCTION: the appointment is looked up in
   * `servicio_mecanico` first, so re-attending a reactivated appointment (or a
   * retried request) returns the existing order instead of failing on the
   * partial unique index `servicio_mecanico_id_cita_uidx`. That lookup is also
   * what makes it safe to call on EVERY write that reaches ATENDIDA.
   *
   * FIELD MAPPING - copied from the appointment, never invented:
   *   - `id_vehiculo` / `descripcion` / `fecha`: straight copy. The description
   *     shares the 500-character ceiling on both tables, so it cannot overflow.
   *   - `id_cita`: the link back; unique per appointment.
   *   - `mano_obra`: 0. The appointment knows nothing about money; the mechanic
   *     types the labour cost when closing the order.
   *   - `tiempo_trabajo`: 0, for the same reason. The appointment's
   *     `duracion_minutos` is the SLOT it reserves on the agenda - derived from
   *     the job type the client picked, not from work already put into the
   *     vehicle - so copying it here would fabricate a "time worked" figure the
   *     mechanic would then have to correct. This column means ACTUAL time, and
   *     only the mechanic knows it, once the job is done.
   *
   * A failure here PROPAGATES. The appointment is already ATENDIDA at that
   * point, so a swallowed error would leave a missing work order nobody ever
   * learns about; surfacing it lets the mechanic retry (reactivate and attend
   * again, or edit the appointment) and this method will finish the job.
   */
  private async asegurarOrdenDeServicio(cita: CitaMecanicaRow): Promise<void> {
    const existente = await this.servicios.obtenerPorCita(cita.id);

    if (existente !== null) {
      return;
    }

    await this.servicios.crear({
      id_vehiculo: cita.id_vehiculo,
      id_cita: cita.id,
      descripcion: cita.descripcion,
      mano_obra: 0,
      tiempo_trabajo: 0,
      fecha: cita.fecha,
    });
  }

  /**
   * Narrows a raw state to the closed set.
   *
   * @throws {ApiError} 400 when the value is not one of PROGRAMADA, ATENDIDA,
   *   CANCELADA.
   */
  private validarEstado(estado: EstadoCitaEntrada): CitaEstado {
    if (typeof estado !== "string" || !CITA_ESTADOS.includes(estado as CitaEstado)) {
      throw ApiError.badRequest("Estado de cita inválido", [
        `El estado debe ser uno de: ${CITA_ESTADOS.join(", ")}.`,
      ]);
    }

    return estado as CitaEstado;
  }

  /** Rejects an `id_vehiculo` that does not match an existing vehicle. */
  private async asegurarVehiculoExiste(idVehiculo: number): Promise<void> {
    const vehiculo = await this.vehiculos.obtenerPorId(idVehiculo);

    if (vehiculo === null || vehiculo === undefined) {
      throw ApiError.notFound("Vehículo no encontrado", [
        `No existe un vehículo con el id ${idVehiculo}.`,
      ]);
    }
  }

  /**
   * The slot guard shared by `crear` and `actualizar`: the range must fit inside
   * the workshop's opening hours for that day, respect Sunday/Saturday rules and
   * booking window, and neither an active appointment nor a mechanic's block may
   * overlap `[hora, hora + duracion)`.
   *
   * @param excluirCitaId Appointment to ignore, so an update does not collide
   *   with the row it is editing.
   */
  private async asegurarFranjaLibre(
    fecha: string,
    hora: string,
    duracionMinutos: number,
    excluirCitaId?: number
  ): Promise<void> {
    await this.asegurarFechaReservable(fecha);

    // No permitir reservar turnos cuya hora de inicio ya pasó (hoy, hora Bolivia).
    if (citaInicioPasado(fecha, hora)) {
      throw ApiError.badRequest("Horario no disponible", [
        "La hora seleccionada ya pasó. Elija un horario disponible a partir de la próxima hora.",
      ]);
    }

    const fin = sumarMinutos(hora, duracionMinutos);
    asegurarDentroDelHorario(hora, fin, fecha);

    const conflictos = await this.citas.listarActivasEnRango(fecha, hora, fin, excluirCitaId);

    if (conflictos.length > 0) {
      throw ApiError.horarioOcupado(
        "La franja horaria solicitada ya está ocupada. Elija otro horario",
        conflictos.map(
          (cita) =>
            `Cita #${cita.id}: ${cita.fecha ?? "—"} ${String(cita.hora ?? "—").slice(0, 5)}, duración ${horasTexto(cita.duracion_minutos)}.`
        )
      );
    }

    // The repository filters by the cita's own duration, so it cannot see the
    // extra hours a lengthened work order added. Scan the whole span up to the
    // requested end and re-check with the real occupied time: a POST must not
    // land in those hours even though the cita row itself ends earlier.
    const candidatos = await this.citas.listarActivasEnRango(fecha, HORA_APERTURA, fin, excluirCitaId);
    const mapaTiempos = await this.tiemposPorCitas(candidatos.map((cita) => cita.id));
    const inicioSolicitado = aMinutos(hora);
    const finSolicitado = aMinutos(fin);
    const extendidos = candidatos.filter((cita) => {
      if (cita.hora === null) {
        return false;
      }

      const inicioCita = aMinutos(cita.hora);

      return rangosSeSolapan(
        inicioCita,
        inicioCita + this.duracionOcupada(cita, mapaTiempos),
        inicioSolicitado,
        finSolicitado
      );
    });

    if (extendidos.length > 0) {
      throw ApiError.horarioOcupado(
        "La franja horaria solicitada ya está ocupada. Elija otro horario",
        extendidos.map(
          (cita) =>
            `Cita #${cita.id}: ${cita.fecha ?? "—"} ${String(cita.hora ?? "—").slice(0, 5)}, duración ${horasTexto(this.duracionOcupada(cita, mapaTiempos))}.`
        )
      );
    }

    const bloqueado = await this.bloqueos.tieneBloqueoEn(fecha, hora, fin);

    if (bloqueado) {
      throw ApiError.horarioBloqueado(
        "El horario solicitado está bloqueado por el taller. Elija otro horario",
        [`Franja solicitada: ${fecha} de ${hora} a ${fin}. Consulte la disponibilidad del día.`]
      );
    }
  }

  /**
   * Booking window and closed-day rules (Bolivia local time).
   *
   * - Sundays: never attended.
   * - Rolling base window: from today through the same calendar day 1 month ahead,
   *   inclusive (e.g. 2026-11-07 -> 2026-12-07).
   * - Dates after the base window are allowed ONLY when the entire base window has
   *   no available slots (all cupos full, considering active appointments and
   *   blocked ranges, with Sunday/Saturday closing rules). This prevents booking
   *   far ahead while there is still capacity in the allowed period.
   */
  private async asegurarFechaReservable(fecha: string): Promise<void> {
    if (diaSemana(fecha) === DIA_DOMINGO) {
      throw ApiError.badRequest("Los domingos no se atiende", [
        "Elija otro día. El taller atiende de lunes a viernes y sábados hasta las 14:00.",
      ]);
    }

    const hoy = hoyBoliviaISO();
    if (compararFecha(fecha, hoy) < 0) {
      throw ApiError.badRequest("No se puede reservar en una fecha pasada", [
        `La fecha solicitada (${fecha}) es anterior a hoy (${hoy}).`,
      ]);
    }

    const baseMax = agregarMeses(hoy, MESES_VENTANA_RESERVA);
    if (compararFecha(fecha, baseMax) <= 0) {
      return;
    }

    const ventanaLlena = await this.ventanaBaseSinCupos(hoy, baseMax);
    if (!ventanaLlena) {
      throw ApiError.badRequest("La fecha está fuera del período de reserva", [
        `Puede reservar desde ${hoy} hasta ${baseMax} (1 mes).`,
        "Las fechas posteriores solo se habilitan cuando todos los cupos del período actual están ocupados.",
      ]);
    }
  }

  /**
   * True when there is NO free slot in [inicio, fin] (inclusive), respecting
   * Sundays, Saturday closing time, active appointments, and blocked ranges.
   * Returns early on the first free slot found.
   */
  private async ventanaBaseSinCupos(inicio: string, fin: string): Promise<boolean> {
    let dia = inicio;
    while (compararFecha(dia, fin) <= 0) {
      if (diaSemana(dia) !== DIA_DOMINGO) {
        const libre = await this.diaTieneCupoLibre(dia);
        if (libre) return false;
      }
      dia = siguienteDia(dia);
    }
    return true;
  }

  private async diaTieneCupoLibre(fecha: string): Promise<boolean> {
    const cierre = horaCierreDelDia(fecha);
    const apertura = aMinutos(HORA_APERTURA);
    const cierreMin = aMinutos(cierre);

    const [citas, bloqueos] = await Promise.all([
      this.citas.listarActivasEnRango(fecha, HORA_APERTURA, cierre),
      this.bloqueos.listarPorFecha(fecha),
    ]);

    for (let inicio = apertura; inicio < cierreMin; inicio += FRANJA_MINUTOS) {
      const finSlot = inicio + FRANJA_MINUTOS;
      if (finSlot > cierreMin) break;

      const reservada = citas.some((cita) => {
        if (cita.hora === null) return false;
        const inicioCita = aMinutos(cita.hora);
        return rangosSeSolapan(inicioCita, inicioCita + cita.duracion_minutos, inicio, finSlot);
      });
      if (reservada) continue;

      const bloqueada = bloqueos.some((bloqueo) =>
        rangosSeSolapan(aMinutos(bloqueo.hora_inicio), aMinutos(bloqueo.hora_fin), inicio, finSlot)
      );
      if (!bloqueada) return true;
    }

    return false;
  }

  /**
   * Validates a `YYYY-MM-DD` query value.
   *
   * @throws {ApiError} 400 when it is missing, malformed or not a real date.
   */
  private normalizarFecha(fecha: string | null | undefined): string {
    if (typeof fecha !== "string" || fecha.trim().length === 0) {
      throw ApiError.badRequest("La fecha es obligatoria", ["Use el formato YYYY-MM-DD."]);
    }

    const valor = fecha.trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor) || !esFechaReal(valor)) {
      throw ApiError.badRequest("La fecha no es válida", [
        `Valor recibido: ${valor}. Use una fecha existente en el calendario con el formato YYYY-MM-DD.`,
      ]);
    }

    return valor;
  }
}
