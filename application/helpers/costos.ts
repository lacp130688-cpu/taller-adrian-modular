/**
 * Service order cost maths.
 *
 * Money arrives as Postgres `numeric` through PostgREST, which serialises it as
 * a JSON number - i.e. it is already an IEEE-754 double by the time it reaches
 * JavaScript. Every total is therefore rounded to two decimals so the API never
 * returns `103.99999999999999`.
 */
import type { Consumo } from "@/types/servicio";

/** The only two fields of a consumption line that affect the total. */
export type ConsumoCosto = Pick<Consumo, "cantidad" | "precio_unitario">;

/**
 * Rounds to two decimals, half away from zero.
 *
 * `Number.EPSILON` nudges values such as `1.005` that sit just below the
 * representable midpoint, so they round the way a human expects instead of
 * returning `1`.
 */
export function redondearMoneda(valor: number): number {
  if (!Number.isFinite(valor)) {
    return 0;
  }

  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

/**
 * Total cost of the materials applied to a service order.
 */
export function calcularTotalMateriales(consumos: ConsumoCosto[]): number {
  const total = consumos.reduce(
    (acumulado, consumo) => acumulado + consumo.cantidad * consumo.precio_unitario,
    0
  );

  return redondearMoneda(total);
}

/**
 * Total billed for a service order: labor plus materials.
 */
export function calcularTotalServicio(manoObra: number, totalMateriales: number): number {
  return redondearMoneda(manoObra + totalMateriales);
}