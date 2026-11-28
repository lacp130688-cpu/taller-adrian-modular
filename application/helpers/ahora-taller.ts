import { utcOffsetMinutos } from "@/config/env";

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
