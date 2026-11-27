/**
 * Business rules for `horario_bloqueado`, the ranges the mechanic closes.
 *
 * Two rules live here instead of in the database (the DDL deliberately has no
 * CHECK, see `supabase/migrations/0001_capacidades_extendidas.sql`):
 *   1. `hora_fin` must be strictly after `hora_inicio` - an empty or inverted
 *      range would block nothing, or block the wrong hours.
 *   2. The date must be current or future on write - a block for a day that
 *      already happened is always a typo (the mechanic closes TODAY or later).
 * Both are 400s with a Spanish message, never a Postgres error.
 */
import { ConsultarBloqueos } from "@/horario-bloqueado/application/use-cases/consultar-bloqueos";
import { utcOffsetMinutos } from "@/config/env";
import type { HorarioBloqueadoRepositoryPort } from "@/horario-bloqueado/domain/ports/horario-bloqueado";
import { SupabaseHorarioBloqueadoRepository } from "@/horario-bloqueado/infrastructure/repositories/supabase-horario-bloqueado.adapter";
import { ApiError } from "@/infrastructure/core/errors/api-error";
import { CitaRepository } from "@/infrastructure/persistence";
import type { Paginado } from "@/infrastructure/persistence";
import type { CitaMecanicaRow, HorarioBloqueadoRow } from "@/infrastructure/core/supabase/types";
import type { PaginationParams } from "@/infrastructure/helpers/utils/pagination";
import { aMinutos, esFechaReal, formatoHora } from "@/infrastructure/helpers/utils/horario";
import {
  HorarioBloqueadoConflictosQuerySchema,
  HorarioBloqueadoCreateSchema,
  HorarioBloqueadoUpdateSchema,
  type HorarioBloqueadoCreateInput,
  type HorarioBloqueadoUpdateInput,
} from "@/infrastructure/helpers/validations";
import { nombreCompletoPersona } from "@/infrastructure/helpers/validations/reglas";

/**
 * Today as `YYYY-MM-DD`, in the SERVER's local timezone.
 *
 * ASSUMPTION: the API runs with `TZ` set to the workshop's timezone (the usual
 * default when self-hosted in the same country). If it ever runs UTC-only,
 * between 21:00 and 24:00 local time the "today" used here would already be
 * tomorrow - set `TZ` explicitly in the deployment instead of patching code.
 */
function fechaHoy(): string {
  const hoy = new Date();

  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(
    hoy.getDate()
  ).padStart(2, "0")}`;
}

/**
 * Offset of the workshop's clock from UTC, in minutes.
 *
 * Cloudflare Workers run in UTC, so `new Date()` there is NOT the mechanic's
 * local time: at 20:00 in Bolivia the UTC date is already tomorrow. The
 * reminder window cannot be computed from the runtime clock, so the offset is
 * explicit and configurable. `-240` is America/La_Paz (Bolivia, no DST), the
 * workshop's timezone.
 */
const OFFSET_TALLER_MINUTOS = (() => {
  const raw = utcOffsetMinutos();
  const valor = raw === undefined || raw === "" ? NaN : Number(raw);

  return Number.isFinite(valor) ? valor : -240;
})();

/** Workshop-local "now", split into a calendar date and minutes since midnight. */
export interface AhoraTaller {
  /** `YYYY-MM-DD` in the workshop's timezone. */
  fecha: string;
  /** Minutes since midnight in the workshop's timezone. */
  minutos: number;
}

/**
 * Current time in the workshop's timezone.
 *
 * Shifting the epoch and reading UTC getters is the dependency-free way to get
 * a fixed-offset local clock: no `Intl`/ICU dependency and no server `TZ`.
 */
export function ahoraEnTaller(): AhoraTaller {
  const desplazado = new Date(Date.now() + OFFSET_TALLER_MINUTOS * 60_000);
  const dosDigitos = (n: number) => String(n).padStart(2, "0");

  return {
    fecha: `${desplazado.getUTCFullYear()}-${dosDigitos(desplazado.getUTCMonth() + 1)}-${dosDigitos(
      desplazado.getUTCDate()
    )}`,
    minutos: desplazado.getUTCHours() * 60 + desplazado.getUTCMinutes(),
  };
}

/**
 * A pending `ABASTECIMIENTO` reminder, ready for the panel.
 *
 * `minutos_restantes` is negative once the range is over; the flag lets the
 * panel distinguish "te quedan 8 minutos" from "ya terminó y no registraste
 * nada", which are different messages.
 */
export interface RecordatorioAbastecimiento {
  id: number;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  motivo: string | null;
  recordatorio_minutos: number;
  /** Minutes until `hora_fin`; negative once the range is over. */
  minutos_restantes: number;
  /** `true` once `hora_fin` has passed and the reminder is still unacknowledged. */
  vencido: boolean;
}

/**
 * An appointment that would stay INSIDE a blocked range.
 *
 * The panel shows this list before saving an agenda block: the block does not
 * cancel these appointments, it only prevents new ones, so the admin must know
 * they exist before closing the day. The vehicle plate and its owner are the
 * way the workshop identifies an appointment in conversation.
 *
 * `vehiculo` and `cliente` are `null` when the row is orphaned (deleted
 * vehicle or owner). The appointment itself is still reported.
 */
export interface ConflictoBloqueo {
  id: number;
  hora: string;
  hora_fin: string;
  duracion_minutos: number;
  estado: CitaMecanicaRow["estado"];
  descripcion: string | null;
  vehiculo: { id: number; placa: string; marca: string | null; modelo: string | null } | null;
  cliente: { id: number; nombre: string } | null;
}

/** Port shape shared by the service, its adapter and contract doubles. */
export type HorarioBloqueadoPuerto = HorarioBloqueadoRepositoryPort;

export class HorarioBloqueadoService {
  private readonly bloqueos: HorarioBloqueadoPuerto;

  private readonly citas: CitaRepository;

  private readonly consultarBloqueos: ConsultarBloqueos;

  constructor(
    repositorio: HorarioBloqueadoPuerto = new SupabaseHorarioBloqueadoRepository(),
    citas: CitaRepository = new CitaRepository()
  ) {
    this.bloqueos = repositorio;
    this.citas = citas;
    this.consultarBloqueos = new ConsultarBloqueos(repositorio);
  }

  /** Page of blocked ranges, chronological. */
  async listar(paginacion: PaginationParams): Promise<Paginado<HorarioBloqueadoRow>> {
    return this.bloqueos.listar({ rango: { from: paginacion.from, to: paginacion.to } });
  }

  /**
   * One blocked range by id.
   *
   * @throws {ApiError} 404 when it does not exist.
   */
  async obtener(id: number): Promise<HorarioBloqueadoRow> {
    const bloqueo = await this.bloqueos.obtenerPorId(id);

    if (bloqueo === null) {
      throw ApiError.notFound("Horario bloqueado no encontrado", [
        `No existe un bloqueo de horario con el id ${id}.`,
      ]);
    }

    return bloqueo;
  }

  /**
   * Creates a blocked range.
   *
   * The UNIQUE `(fecha, hora_inicio)` constraint in the database turns a
   * double-submit into a 409 via `handleApiError` (`23505`), which is exactly
   * the right answer: the range is already blocked.
   *
   * @throws {ApiError} 400 on schema violation, on `hora_fin <= hora_inicio`,
   *   or on a past date; 409 when the same range is already blocked.
   */
  async crear(input: unknown): Promise<HorarioBloqueadoRow> {
    const data: HorarioBloqueadoCreateInput = HorarioBloqueadoCreateSchema.parse(input);

    this.asegurarRangoValido(data.hora_inicio, data.hora_fin);
    this.asegurarFechaNoPasada(data.fecha);

    return this.bloqueos.crear({
      fecha: data.fecha,
      hora_inicio: data.hora_inicio,
      hora_fin: data.hora_fin,
      motivo: data.motivo ?? null,
      tipo: data.tipo,
      recordatorio_minutos: data.recordatorio_minutos,
    });
  }

  /**
   * Updates a blocked range (any subset of fields).
   *
   * The range check runs on the MERGED result (stored row + payload): the
   * partial schema alone cannot see that `hora_fin` without `hora_inicio`
   * would collapse the range against what is stored.
   *
   * @throws {ApiError} 400 on schema violation or invalid merged range,
   *   404 when the block does not exist.
   */
  async actualizar(id: number, input: unknown): Promise<HorarioBloqueadoRow> {
    const data: HorarioBloqueadoUpdateInput = HorarioBloqueadoUpdateSchema.parse(input);

    const actual = await this.obtener(id);

    const horaInicio = data.hora_inicio ?? actual.hora_inicio;
    const horaFin = data.hora_fin ?? actual.hora_fin;
    this.asegurarRangoValido(horaInicio, horaFin);

    // Only a NEW date is validated: editing `motivo` of an old block must not
    // be rejected just because that day already happened.
    if (data.fecha !== undefined) {
      this.asegurarFechaNoPasada(data.fecha);
    }

    const actualizado = await this.bloqueos.actualizar(id, {
      ...(data.fecha !== undefined ? { fecha: data.fecha } : {}),
      ...(data.hora_inicio !== undefined ? { hora_inicio: data.hora_inicio } : {}),
      ...(data.hora_fin !== undefined ? { hora_fin: data.hora_fin } : {}),
      ...(data.motivo !== undefined ? { motivo: data.motivo } : {}),
      ...(data.tipo !== undefined ? { tipo: data.tipo } : {}),
      ...(data.recordatorio_minutos !== undefined
        ? { recordatorio_minutos: data.recordatorio_minutos }
        : {}),
      // Changing the kind of block gives the reminder a clean slate. Editing
      // anything else must NOT resurrect a reminder the admin already closed.
      ...(data.tipo !== undefined && data.tipo !== actual.tipo
        ? { recordatorio_atendido_at: null }
        : {}),
    });

    if (actualizado === null) {
      throw ApiError.notFound("Horario bloqueado no encontrado", [
        `No existe un bloqueo de horario con el id ${id}.`,
      ]);
    }

    return actualizado;
  }

  /**
   * Deletes a blocked range.
   *
   * @throws {ApiError} 404 when it does not exist (or the delete matched no row).
   */
  async eliminar(id: number): Promise<void> {
    await this.obtener(id);

    const eliminado = await this.bloqueos.eliminar(id);

    if (!eliminado) {
      throw ApiError.notFound("Horario bloqueado no encontrado", [
        `No existe un bloqueo de horario con el id ${id}.`,
      ]);
    }
  }

  /**
   * Every block of one day, for the availability screen.
   *
   * @throws {ApiError} 400 when the date is missing or malformed.
   */
  async listarPorFecha(fecha: string): Promise<HorarioBloqueadoRow[]> {
    return this.consultarBloqueos.porFecha(this.normalizarFecha(fecha));
  }

  /**
   * Appointments that a candidate block would leave inside its range.
   *
   * ADVISORY, not a gate: the panel shows the list and the admin still decides.
   * Rejecting the block would be wrong - closing the workshop does not require
   * cancelling appointments, and a hard 409 would force the admin to destroy
   * the agenda before being allowed to close.
   *
   * Cancelled appointments are excluded: they occupy no slot. The overlap test
   * is the same half-open rule the booking path uses, so both directions agree
   * on what "inside the range" means.
   *
   * @throws {ApiError} 400 when the range is missing, malformed or inverted.
   */
  async conflictosDeBloqueo(input: unknown): Promise<ConflictoBloqueo[]> {
    const data = HorarioBloqueadoConflictosQuerySchema.parse(input);

    this.asegurarRangoValido(data.hora_inicio, data.hora_fin);

    const citas = await this.citas.listarActivasEnRangoConVehiculo(
      data.fecha,
      data.hora_inicio,
      data.hora_fin
    );

    return citas.flatMap(({ cita, vehiculo, cliente }) => {
      // `listarActivasEnRango` already drops rows without a clock time; the
      // guard is here because the column is nullable in the row type.
      if (cita.hora === null) {
        return [];
      }

      const inicio = aMinutos(cita.hora);

      return [
        {
          id: cita.id,
          hora: formatoHora(inicio),
          hora_fin: formatoHora(inicio + cita.duracion_minutos),
          duracion_minutos: cita.duracion_minutos,
          estado: cita.estado,
          descripcion: cita.descripcion,
          vehiculo:
            vehiculo === null
              ? null
              : {
                  id: vehiculo.id,
                  placa: vehiculo.placa,
                  marca: vehiculo.marca,
                  modelo: vehiculo.modelo,
                },
          cliente:
            cliente === null
              ? null
              : {
                  id: cliente.id,
                  nombre: nombreCompletoPersona(cliente.nombres ?? "", cliente.apellidos ?? ""),
                },
        },
      ];
    });
  }

  /**
   * `ABASTECIMIENTO` blocks of the workshop's current day whose reminder is due.
   *
   * A reminder is due when the range enters its warning window
   * (`hora_fin - recordatorio_minutos`) and stays due until the admin
   * acknowledges it, so closing and reopening the panel brings it back. Once
   * the day is over it stops being returned: a week-old "don't forget to
   * register what you bought" is noise, not a reminder.
   *
   * Sorted by urgency: the range that ends first comes first.
   *
   * @param ahora Workshop-local clock; injectable so tests do not depend on the
   *   machine's timezone.
   */
  async recordatoriosAbastecimientoPendientes(
    ahora: AhoraTaller = ahoraEnTaller()
  ): Promise<RecordatorioAbastecimiento[]> {
    const bloqueos = await this.consultarBloqueos.porFecha(ahora.fecha);

    return bloqueos
      .filter(
        (bloqueo) =>
          bloqueo.tipo === "ABASTECIMIENTO" && bloqueo.recordatorio_atendido_at === null
      )
      .map((bloqueo): RecordatorioAbastecimiento => {
        const fin = aMinutos(bloqueo.hora_fin);

        return {
          id: bloqueo.id,
          fecha: bloqueo.fecha,
          hora_inicio: bloqueo.hora_inicio,
          hora_fin: bloqueo.hora_fin,
          motivo: bloqueo.motivo,
          recordatorio_minutos: bloqueo.recordatorio_minutos,
          minutos_restantes: fin - ahora.minutos,
          vencido: ahora.minutos >= fin,
        };
      })
      .filter((recordatorio) => recordatorio.minutos_restantes <= recordatorio.recordatorio_minutos)
      .sort((a, b) => a.minutos_restantes - b.minutos_restantes);
  }

  /**
   * Marks an `ABASTECIMIENTO` reminder as acknowledged.
   *
   * Idempotent: acknowledging twice just refreshes the timestamp. A `GENERAL`
   * block has no reminder, so asking to acknowledge one is a client bug and is
   * rejected with a 400 that explains it.
   *
   * @throws {ApiError} 404 when the block does not exist, 400 when it is not an
   *   abastecimiento block.
   */
  async atenderRecordatorioAbastecimiento(id: number): Promise<HorarioBloqueadoRow> {
    const bloqueo = await this.obtener(id);

    if (bloqueo.tipo !== "ABASTECIMIENTO") {
      throw ApiError.badRequest("Ese bloqueo no es de abastecimiento", [
        `El bloqueo ${id} es de tipo ${bloqueo.tipo}; solo los de abastecimiento tienen recordatorio.`,
      ]);
    }

    const actualizado = await this.bloqueos.marcarRecordatorioAtendido(
      id,
      new Date().toISOString()
    );

    if (actualizado === null) {
      throw ApiError.notFound("Horario bloqueado no encontrado", [
        `No existe un bloqueo de horario con el id ${id}.`,
      ]);
    }

    return actualizado;
  }

  /**
   * Rejects an empty or inverted range.
   *
   * Values may come as `HH:MM` (payload) or `HH:MM:SS` (stored row), which is
   * why the comparison goes through `aMinutos` and never through string
   * ordering.
   *
   * @throws {ApiError} 400 when `hora_fin <= hora_inicio`.
   */
  private asegurarRangoValido(horaInicio: string, horaFin: string): void {
    if (aMinutos(horaFin) <= aMinutos(horaInicio)) {
      throw ApiError.badRequest("La hora de fin debe ser posterior a la hora de inicio", [
        `Inicio: ${horaInicio}. Fin: ${horaFin}.`,
      ]);
    }
  }

  /** @throws {ApiError} 400 when the date is before today. */
  private asegurarFechaNoPasada(fecha: string): void {
    const hoy = fechaHoy();

    if (fecha < hoy) {
      throw ApiError.badRequest("La fecha del bloqueo debe ser actual o futura", [
        `La fecha ${fecha} ya pasó; hoy es ${hoy}.`,
      ]);
    }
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
