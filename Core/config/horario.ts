/**
 * Opening hours of the workshop, as constants.
 *
 * WHY CONSTANTS AND NOT DATABASE SETTINGS: the schedule changes rarely and is
 * an operational fact of the shop, not tenant data. A settings table nobody
 * would maintain is worse than a documented file. The workshop can change
 * apertura/cierre HERE (and only here), then redeploy - no migration needed.
 *
 * INVARIANTS the rest of the code assumes:
 *   - Both values are valid 24-hour `HH:MM` clock times.
 *   - `HORA_CIERRE` is strictly greater than `HORA_APERTURA` (no night shift).
 *   - Slots are walked from apertura to cierre in `FRANJA_MINUTOS` steps, so
 *     `HORA_APERTURA` should be aligned to the slot grid.
 */

/** Time the workshop opens (Mon–Sat default opening). */
export const HORA_APERTURA = "09:00";

/** Time the workshop closes (Mon–Fri). */
export const HORA_CIERRE = "18:00";

/**
 * Saturday closes earlier: service is available only until 14:00.
 * The last 60-minute slot starts at 13:00 and ends exactly at 14:00.
 */
export const HORA_CIERRE_SABADO = "14:00";

/** Sunday: no service. (JS Date day 0 = Sunday, 6 = Saturday) */
export const DIA_DOMINGO = 0;
export const DIA_SABADO = 6;

/**
 * Duration of one slot, in minutes.
 *
 * The workshop rule is "rangos de entre una hora": 60 minutes is both the
 * default and the minimum appointment length (`duracion_minutos` min 60).
 */
export const FRANJA_MINUTOS = 60;

/** Rolling booking window for clients: 1 calendar month from "today" (Bolivia). */
export const MESES_VENTANA_RESERVA = 1;

/**
 * End-user facing summary of the schedule, in Spanish.
 *
 * Mon–Fri 09:00–18:00 (last slot 17:00). Saturday 09:00–14:00 (last slot 13:00).
 * Sunday closed.
 */
export const HORARIO_HELP =
  "El taller atiende de lunes a viernes de 09:00 a 18:00 (turnos hasta las 17:00) y sábados de 09:00 a 14:00 (turnos hasta las 13:00). Domingos no se atiende.";
