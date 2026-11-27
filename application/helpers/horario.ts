/**
 * Pure time/date helpers shared by the appointment-slot machinery.
 *
 * Everything here is deliberately dependency free and side effect free: the
 * repository layer uses it to decide overlap in memory, the services use it to
 * build slots and to validate ranges, and the zod schemas use the calendar
 * check. Keeping one implementation prevents the classic bug where the write
 * path and the availability path disagree about what "overlaps" means.
 *
 * WHY IN-MEMORY AT ALL: PostgREST has no interval arithmetic, so a predicate
 * like `hora < fin AND hora + duracion_minutos * interval '1 minute' > inicio`
 * cannot be expressed as a filter. One day holds a handful of rows (the shop
 * books hourly), so fetching the day and filtering here is both correct and
 * cheaper than any two-query approximation.
 */

/**
 * Rejects dates that do not exist in the calendar, such as `2024-02-31`.
 *
 * A regex alone is not enough: `Date.parse` happily rolls an overflow day over
 * into the next month, so the only reliable check is to parse the value and
 * verify that it round-trips back to the same string. The same check lives in
 * `lib/validations/cita.validation.ts`; it is duplicated rather than imported
 * so schemas stay self-contained.
 */
export function esFechaReal(isoDate: string): boolean {
  const parsed = Date.parse(`${isoDate}T00:00:00.000Z`);

  if (Number.isNaN(parsed)) {
    return false;
  }

  return new Date(parsed).toISOString().slice(0, 10) === isoDate;
}

/**
 * Converts a clock time to minutes since midnight.
 *
 * Accepts both `HH:MM` (request payloads) and `HH:MM:SS` (what PostgREST
 * serialises a Postgres `time` column as), which is why only the first two
 * fields are read. `24:00` maps to `1440`, the end-of-day marker produced when
 * an appointment ends exactly at midnight.
 *
 * @throws {Error} on a malformed value; upstream code always validates first,
 *                 so this only fires on corrupted data and degrades to a 500.
 */
export function aMinutos(hora: string): number {
  const partes = hora.split(":");
  const horas = Number.parseInt(partes[0], 10);
  const minutos = partes.length > 1 ? Number.parseInt(partes[1], 10) : 0;

  if (!Number.isFinite(horas) || !Number.isFinite(minutos)) {
    throw new Error(`Invalid clock time: "${hora}"`);
  }

  return horas * 60 + minutos;
}

/**
 * Converts minutes since midnight back to `HH:MM`.
 *
 * `formatoHora(1440)` returns `"24:00"`: Postgres accepts `time '24:00'` and,
 * as a pure string for range comparisons, it sorts after every real time. It is
 * only reachable when an appointment ends exactly at midnight.
 */
export function formatoHora(minutos: number): string {
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;

  return `${String(horas).padStart(2, "0")}:${String(resto).padStart(2, "0")}`;
}

/**
 * Half-open interval overlap: `[inicioA, finA)` vs `[inicioB, finB)`.
 *
 * Rule (the same one SQL would express as
 * `start < otro.end AND end > otro.start`): two ranges overlap when each one
 * starts before the other ends. The comparison is STRICT, so a block that ends
 * exactly when a slot starts does not block it - that is what lets the shop
 * book 10:00-11:00 and 11:00-12:00 back to back.
 */
export function rangosSeSolapan(
  inicioA: number,
  finA: number,
  inicioB: number,
  finB: number
): boolean {
  return inicioA < finB && finA > inicioB;
}
