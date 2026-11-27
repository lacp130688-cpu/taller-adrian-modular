/**
 * Business rules for `servicio_mecanico` and for the `consumo` lines it owns.
 *
 * This service is the most involved of the layer because registering a
 * consumption is a two-table operation: a row in `consumo` AND a matching
 * `movimiento_inventario` SALIDA (spec rules 20, 21).
 */
import { z } from "zod";

import { ApiError } from "@/infrastructure/core/errors/api-error";
import type { AuthUser } from "@/infrastructure/core/auth/get-user";
import {
  CerrarOrdenServicio,
  CrearOrdenServicio,
  ListarConsumosServicio,
  ListarOrdenesServicio,
} from "@/servicio/application/use-cases/ordenes-servicio";
import type {
  Paginado,
  ConsumoConRepuestoFila as ConsumoConRepuesto,
  ConsumoFila as ConsumoRow,
  OrdenServicioFila as ServicioMecanicoRow,
  OrdenServicioUpdate as ServicioMecanicoUpdate,
} from "@/servicio/domain/entities/servicio";
import type { RepuestoFila as RepuestoInsumoRow } from "@/inventario/domain/entities/repuesto-inventario";
import type { InventarioRepositoryPort, LecturaRepuestosPort } from "@/inventario/domain/ports/repuesto-inventario";
import type { LecturaCitasPort, LecturaVehiculosPort, ServicioRepositoryPort } from "@/servicio/domain/ports/servicio";
import { SupabaseCitaRepository, SupabaseVehiculosParaCita } from "@/cita/infrastructure/repositories/supabase-cita.adapter";
import { SupabaseInventarioRepository, SupabaseRepuestoRepository } from "@/inventario/infrastructure/repositories/supabase-repuesto-inventario.adapter";
import { SupabaseServicioRepository } from "@/servicio/infrastructure/repositories/supabase-servicio.adapter";
import { ahoraEnTaller } from "@/horario-bloqueado/application/use-cases/horario-bloqueado.service";
import {
  calcularTotalMateriales,
  calcularTotalServicio,
  redondearMoneda,
} from "@/infrastructure/helpers/utils/costos";
import type { PaginationParams } from "@/infrastructure/helpers/utils/pagination";
import {
  ServicioMecanicoCreateSchema,
  ServicioMecanicoUpdateSchema,
  type ServicioMecanicoCreateInput,
  type ServicioMecanicoUpdateInput,
} from "@/infrastructure/helpers/validations";
import type { ServicioEstadoFiltro } from "@/types/api";

/**
 * Turns a numeric string into a number, leaving every other value untouched.
 *
 * Mirrors the helpers in `lib/validations/*.validation.ts`: `z.coerce.number()`
 * would turn a missing field into `NaN` and report it as an invalid type instead
 * of a missing one. Duplicated rather than imported because those helpers are
 * module-private.
 */
function toNumberCandidate(value: unknown): unknown {
  if (typeof value === "string" && value.trim().length > 0) {
    return Number(value);
  }

  return value;
}

/** Required positive integer: a foreign key or a quantity. */
function enteroPositivo(etiqueta: string) {
  return z.preprocess(
    toNumberCandidate,
    z
      .number({
        required_error: `${etiqueta} es obligatorio`,
        invalid_type_error: `${etiqueta} debe ser un número`,
      })
      .int(`${etiqueta} debe ser un número entero`)
      .positive(`${etiqueta} debe ser mayor que cero`)
  );
}

/**
 * Payload of `POST /servicios/:id/consumos`.
 *
 * `precio_unitario` is NOT part of the input: the service always takes the
 * current `repuesto_insumo.precio_venta` and freezes it on the consumption line,
 * which is what makes historical totals stable after a price change (rules 21
 * and 22). Letting the client send it would defeat that.
 */
const ConsumoRegistroSchema = z
  .object({
    id_repuesto: enteroPositivo("El repuesto"),
    cantidad: enteroPositivo("La cantidad"),
  })
  .strict();

/** Validated consumption payload. */
export type ConsumoRegistroInput = z.infer<typeof ConsumoRegistroSchema>;

/**
 * Payload of `PATCH /consumos/:id`.
 *
 * Every field is optional: the service re-derives the price when the part
 * changes and keeps the frozen price when only the quantity changes.
 */
const ConsumoActualizacionSchema = ConsumoRegistroSchema.partial().strict();

/** Validated partial consumption payload. */
export type ConsumoActualizacionInput = z.infer<typeof ConsumoActualizacionSchema>;

/** Cost breakdown of a service order. */
export interface CostoServicio {
  id_servicio: number;
  /** Labor cost as stored on the service order. */
  mano_obra: number;
  /** Sum of `cantidad * precio_unitario` over every consumption line. */
  total_materiales: number;
  /**
   * Weighted average of the frozen unit prices. `null` when the order has no
   * materials, where a mean over an empty set would be meaningless.
   */
  precio_unitario_promedio: number | null;
  /** `mano_obra + total_materiales`. */
  total_servicio: number;
}

/** Port aliases shared by the service, its adapters and contract doubles. */
export type ServicioPuerto = ServicioRepositoryPort;
export type CitasPuerto = LecturaCitasPort;
export type VehiculosPuerto = Pick<LecturaVehiculosPort, "obtenerPorId">;
export type RepuestosPuerto = LecturaRepuestosPort;
export type InventarioPuerto = Pick<InventarioRepositoryPort, "stockDeRepuesto" | "crearMovimiento">;

export class ServicioService {
  private readonly servicios: ServicioPuerto;
  private readonly vehiculos: VehiculosPuerto;
  private readonly repuestos: RepuestosPuerto;
  private readonly inventario: InventarioPuerto;
  private readonly citas: CitasPuerto;

  constructor(
    servicios: ServicioPuerto = new SupabaseServicioRepository(),
    vehiculos: VehiculosPuerto = new SupabaseVehiculosParaCita(),
    repuestos: RepuestosPuerto = new SupabaseRepuestoRepository(),
    inventario: InventarioPuerto = new SupabaseInventarioRepository(),
    citas: CitasPuerto = new SupabaseCitaRepository()
  ) {
    this.servicios = servicios;
    this.vehiculos = vehiculos;
    this.repuestos = repuestos;
    this.inventario = inventario;
    this.citas = citas;
  }

  /**
   * Page of service orders, most recent first.
   *
   * `estado` is the DERIVED lifecycle filter documented in `types/api.ts`; it is
   * applied by the repository so it covers the whole table, not just the page the
   * client is holding.
   */
  async listar(
    paginacion: PaginationParams,
    estado?: ServicioEstadoFiltro
  ): Promise<Paginado<ServicioMecanicoRow>> {
    return new ListarOrdenesServicio(this.servicios).ejecutar(
      { from: paginacion.from, to: paginacion.to },
      estado
    );
  }

  /**
   * One service order by id.
   *
   * @throws {ApiError} 404 when it does not exist.
   */
  async obtener(id: number): Promise<ServicioMecanicoRow> {
    const servicio = await this.servicios.obtenerPorId(id);

    if (servicio === null) {
      throw ApiError.notFound("Servicio no encontrado", [
        `No existe un servicio con el id ${id}.`,
      ]);
    }

    return servicio;
  }

  /**
   * Creates a service order.
   *
   * Rules 6, 7 and 8: the vehicle must exist, `mano_obra` >= 0 and
   * `tiempo_trabajo` >= 0. The last two are already enforced by
   * `ServicioMecanicoCreateSchema` with Spanish messages, so this method does
   * not duplicate the comparison - it only has to make sure the schema runs.
   *
   * @throws {ApiError} 400 on schema violation or on a visit that belongs to
   *   another vehicle, 404 for an unknown vehicle or visit.
   */
  async crear(input: unknown): Promise<ServicioMecanicoRow> {
    const data: ServicioMecanicoCreateInput = ServicioMecanicoCreateSchema.parse(input);

    await this.asegurarVehiculoExiste(data.id_vehiculo);
    const idCita = await this.resolverIdCita(data.id_cita, data.id_vehiculo);

    return new CrearOrdenServicio(this.servicios).ejecutar({
      id_vehiculo: data.id_vehiculo,
      id_cita: idCita,
      descripcion: data.descripcion ?? null,
      mano_obra: data.mano_obra,
      tiempo_trabajo: data.tiempo_trabajo,
      fecha: data.fecha ?? null,
    });
  }

  /**
   * Updates a service order.
   *
   * The appointment link is resolved ONLY when the payload mentions `id_cita`,
   * so a partial update that says nothing about it leaves the existing link
   * alone, while an explicit `null` unlinks the order from its visit.
   *
   * @throws {ApiError} 400 on schema violation or when the requested visit
   *   belongs to another vehicle, 404 when the order, the target vehicle or the
   *   visit is missing, 409 when the order is concluded.
   */
  async actualizar(id: number, input: unknown): Promise<ServicioMecanicoRow> {
    const data: ServicioMecanicoUpdateInput = ServicioMecanicoUpdateSchema.parse(input);

    const actual = await this.obtener(id);

    // Freezing wins over every other business rule: telling the caller about a
    // vehicle mismatch on an order they cannot edit would send them down a dead
    // end. Reopening is the only way forward.
    this.asegurarNoConcluida(actual);

    if (data.id_vehiculo !== undefined) {
      await this.asegurarVehiculoExiste(data.id_vehiculo);
    }

    const idVehiculoObjetivo = data.id_vehiculo ?? actual.id_vehiculo;

    // Moving an order to another vehicle while it still points at a visit of
    // the previous one would leave a link to a different car, and the admin
    // form clears its visit select on a vehicle change (so it sends no
    // `id_cita`). Reject instead of persisting that mismatch and ask for an
    // explicit choice.
    if (
      data.id_vehiculo !== undefined &&
      data.id_vehiculo !== actual.id_vehiculo &&
      data.id_cita === undefined &&
      actual.id_cita != null
    ) {
      throw ApiError.badRequest("Elegí una visita para esa orden", [
        `La orden ${id} está vinculada a la visita ${actual.id_cita}, que pertenece a otro vehículo. ` +
          "Elegí una visita del vehículo nuevo o desvinculá la orden.",
      ]);
    }

    const idCita =
      data.id_cita !== undefined ? await this.resolverIdCita(data.id_cita, idVehiculoObjetivo) : undefined;

    // Only the keys actually present in the payload are written, so a partial
    // update can never blank out a column it did not mention.
    const actualizado = await this.servicios.actualizar(id, {
      ...(data.id_vehiculo !== undefined ? { id_vehiculo: data.id_vehiculo } : {}),
      ...(data.id_cita !== undefined ? { id_cita: idCita } : {}),
      ...(data.descripcion !== undefined ? { descripcion: data.descripcion } : {}),
      ...(data.mano_obra !== undefined ? { mano_obra: data.mano_obra } : {}),
      ...(data.tiempo_trabajo !== undefined ? { tiempo_trabajo: data.tiempo_trabajo } : {}),
      ...(data.fecha !== undefined ? { fecha: data.fecha } : {}),
    });

    if (actualizado === null) {
      throw ApiError.notFound("Servicio no encontrado", [
        `No existe un servicio con el id ${id}.`,
      ]);
    }

    return actualizado;
  }

  /**
   * Closes the work of a service order, freezing it.
   *
   * The timestamp and the author are server-side facts: `concluido_at` comes from
   * the clock and `concluido_por` from the authenticated user, never from the
   * request body. Closing an already closed order is a 409 instead of a silent
   * no-op, because a second "close" means the caller is working from stale state.
   *
   * @throws {ApiError} 404 when the order does not exist, 409 when it is already
   *   concluded or when its date is in the future.
   */
  async concluir(id: number, user: AuthUser): Promise<ServicioMecanicoRow> {
    const servicio = await this.obtener(id);

    if (servicio.concluido_at != null) {
      throw ApiError.conflict("La orden de servicio ya está concluida");
    }

    // A work order records work that ALREADY happened, so its date cannot be in
    // the future. Without this guard an order inherited from an appointment
    // marked as attended ahead of time can be closed today and then claim a
    // service performed on a date that has not arrived. `fecha` is a DATE column
    // serialised as `YYYY-MM-DD`, so comparing it as a string against the
    // workshop-local date is exact - no timezone maths needed here.
    const hoy = ahoraEnTaller().fecha;
    if (servicio.fecha !== null && servicio.fecha.slice(0, 10) > hoy) {
      throw ApiError.conflict("La orden de servicio tiene una fecha futura", [
        `La fecha de la orden es ${servicio.fecha}, posterior a hoy (${hoy}).`,
        "Corregí la fecha de la orden antes de concluirla.",
      ]);
    }

    return this.guardarCierre(id, {
      concluido_at: new Date().toISOString(),
      concluido_por: user.email ?? user.userId,
    });
  }

  /**
   * Reopens a concluded order so it can be edited again.
   *
   * Both closure columns are cleared together: leaving `concluido_por` behind
   * would describe an author for a closure that no longer exists.
   *
   * @throws {ApiError} 404 when the order does not exist, 409 when it is not
   *   concluded.
   */
  async reabrir(id: number): Promise<ServicioMecanicoRow> {
    const servicio = await this.obtener(id);

    if (servicio.concluido_at == null) {
      throw ApiError.conflict("La orden de servicio no está concluida");
    }

    return this.guardarCierre(id, { concluido_at: null, concluido_por: null });
  }

  /**
   * Deletes a service order. HARD delete.
   *
   * The consumptions of the order are removed first, explicitly, so the behaviour
   * does not depend on whether the FK was declared with `ON DELETE CASCADE` or
   * not. Each removal appends a compensating ENTRADA through
   * `eliminarConsumo`, so the stock of every consumed part is restored.
   *
   * @throws {ApiError} 404 when the order does not exist, 409 when it is
   *   concluded, 500 when a consumption is deleted but its compensating stock
   *   movement fails.
   */
  async eliminar(id: number): Promise<void> {
    this.asegurarNoConcluida(await this.obtener(id));

    const consumos = await this.servicios.listarConsumos(id);

    for (const consumo of consumos) {
      await this.eliminarConsumo(consumo.id);
    }

    const eliminado = await this.servicios.eliminar(id);

    if (!eliminado) {
      throw ApiError.notFound("Servicio no encontrado", [
        `No existe un servicio con el id ${id}.`,
      ]);
    }
  }

  /** One service order with its vehicle and every material applied to it. */
  async obtenerConDetalles(id: number) {
    const detalle = await this.servicios.obtenerConDetalles(id);

    if (detalle === null) {
      throw ApiError.notFound("Servicio no encontrado", [
        `No existe un servicio con el id ${id}.`,
      ]);
    }

    return detalle;
  }

  /**
   * Materials applied to a service order, each with the part name.
   *
   * @throws {ApiError} 404 when the order does not exist. The existence check
   *   runs first on purpose: an unknown order has no consumptions, and returning
   *   an empty list for a typo'd id would hide a real client bug.
   */
  async listarConsumos(idServicio: number): Promise<ConsumoConRepuesto[]> {
    await this.obtener(idServicio);

    return new ListarConsumosServicio(this.servicios).porOrden(idServicio);
  }

  /**
   * Cost breakdown of a service order.
   *
   * `total_materiales` is computed from the FROZEN `consumo.precio_unitario`,
   * never from the current catalogue price, so a price change never rewrites
   * history (rule 22).
   *
   * @throws {ApiError} 404 when the order does not exist.
   */
  async calcularCosto(idServicio: number): Promise<CostoServicio> {
    const servicio = await this.obtener(idServicio);
    const consumos = await this.servicios.listarConsumos(idServicio);

    const totalMateriales = calcularTotalMateriales(consumos);
    const totalUnidades = consumos.reduce((total, consumo) => total + consumo.cantidad, 0);

    return {
      id_servicio: servicio.id,
      mano_obra: servicio.mano_obra,
      total_materiales: totalMateriales,
      precio_unitario_promedio:
        totalUnidades > 0 ? redondearMoneda(totalMateriales / totalUnidades) : null,
      total_servicio: calcularTotalServicio(servicio.mano_obra, totalMateriales),
    };
  }

  /**
   * Registers a material consumption on a service order.
   *
   * Orchestration, in order:
   *   1. the service order exists (rule 9);
   *   2. the part exists (rule 10) and its current `precio_venta` is read;
   *   3. `cantidad > 0` (rule 11); `precio_unitario >= 0` (rule 12) is checked on
   *      the catalogue row, because the assumed DDL does not constrain it;
   *   4. the available stock covers the quantity (rules 18, 19, 20), otherwise
   *      409;
   *   5. the `consumo` row is inserted with the FROZEN unit price (rule 21);
   *   6. a `movimiento_inventario` SALIDA of the same quantity is appended, so
   *      the ledger and the consumption stay in sync (rule 20).
   *
   * ATOMICITY: the assumed schema exposes no transactional RPC - `Functions` is
   * empty in `lib/supabase/types.ts` and the project may not add one - so these
   * two INSERTs are NOT atomic. The order matters: the stock check happens first
   * and the movement is written last, so the failure mode is "consumption row
   * present, movement missing", which leaves the ledger understating the
   * consumption (stock too high, conservative) rather than the dangerous inverse,
   * "stock decremented with no consumption to justify it". If step 6 throws, the
   * already-inserted consumption is rolled back by hand and the original error is
   * rethrown, which covers the realistic failure (a dropped connection) but not a
   * process crash between the two statements.
   *
   * Known concurrency gap: two simultaneous consumptions of the same part can
   * both read the same stock and both pass the check, overselling the part. The
   * fix is a Postgres function doing `SELECT ... FOR UPDATE` on the part row (or
   * a serializable transaction) called through `supabase.rpc`. Tracked as a
   * future ticket: "make consumo + movimiento transactional in Postgres".
   *
   * @throws {ApiError} 400 on invalid payload, 404 for a missing order or part,
   *   409 when the order is concluded or the stock is insufficient.
   */
  async registrarConsumo(idServicio: number, input: unknown): Promise<ConsumoRow> {
    const data: ConsumoRegistroInput = ConsumoRegistroSchema.parse(input);

    // Rule 9: the consumption must hang off an existing service order.
    this.asegurarNoConcluida(await this.obtener(idServicio));

    // Rule 10: the part must exist. Its current sale price is the price we freeze.
    const repuesto = await this.repuestos.obtenerPorId(data.id_repuesto);

    if (repuesto === null) {
      throw ApiError.notFound("Repuesto no encontrado", [
        `No existe un repuesto o insumo con el id ${data.id_repuesto}.`,
      ]);
    }

    if (repuesto.precio_venta < 0) {
      throw ApiError.conflict("El precio de venta del repuesto es inválido", [
        "Actualice el precio del repuesto antes de consumirlo.",
      ]);
    }

    // Tope del item (si tiene): se valida con el total de la orden ANTES de
    // leer stock o escribir nada, para que un rechazo nunca mueva inventario.
    await this.asegurarTopeCantidad(data.id_repuesto, data.cantidad, idServicio);

    // Rules 18, 19 and 20: never negative stock, never more SALIDA than ENTRADA.
    const stockActual = await this.inventario.stockDeRepuesto(data.id_repuesto);

    if (data.cantidad > stockActual) {
      throw ApiError.conflict("No hay stock suficiente del repuesto", [
        `Stock disponible: ${stockActual}.`,
        `Cantidad solicitada: ${data.cantidad}.`,
      ]);
    }

    // Rule 21: the unit price is frozen at the moment of consumption.
    const consumo = await this.servicios.crearConsumo({
      id_servicio: idServicio,
      id_repuesto: data.id_repuesto,
      cantidad: data.cantidad,
      precio_unitario: repuesto.precio_venta,
    });

    // Rule 20: the ledger entry is the counterpart of the consumption.
    try {
      await this.inventario.crearMovimiento({
        id_repuesto: data.id_repuesto,
        tipo: "SALIDA",
        cantidad: data.cantidad,
      });
    } catch (error) {
      // Best-effort compensation: remove the consumption we just wrote so the two
      // tables do not drift. A failure to compensate is logged, not thrown on its
      // own, because the original error is the one worth reporting.
      try {
        await this.servicios.eliminarConsumo(consumo.id);
      } catch (compensationError) {
        console.error(
          `[ServicioService.registrarConsumo] Could not roll back consumo ${consumo.id} after a failed movement insert`,
          compensationError
        );
      }

      throw error;
    }

    return consumo;
  }

  /**
   * Updates a consumption line, resynchronising the stock ledger.
   *
   * The unit price is re-derived from the part ONLY when the part itself changes.
   * Changing the quantity keeps the frozen price, so editing how much was used
   * never re-prices the history (rule 21). A price change alone never touches
   * the ledger.
   *
   * Ledger resync, in order:
   *   1. validate everything BEFORE any mutation: the new part exists, its
   *      `precio_venta` is valid, `cantidad > 0` (schema), and every SALIDA the
   *      update would append is covered by the current stock (rules 18-20),
   *      otherwise 409;
   *   2. part change (old -> new): append ENTRADA(old part, old quantity) and
   *      SALIDA(new part, final quantity), both tagged with a `motivo` so the
   *      audit trail explains the pair;
   *   3. quantity-only change: append SALIDA(delta) when the quantity grows or
   *      ENTRADA(|delta|) when it shrinks, tagged with a `motivo`;
   *   4. update the `consumo` row last.
   *
   * ATOMICITY: same non-transactional trade-off as `registrarConsumo`, but with
   * the opposite write order. Movements are appended FIRST so the row update can
   * never be validated against a stock the ledger does not yet reflect; the cost
   * is that a failed row update (step 4) leaves the ledger already resynced while
   * the line still shows the old values. That half-applied state is never
   * returned as success: it is surfaced as a 500 telling the operator to review
   * the line and the stock manually. When the second of the two part-change
   * movements fails, the first is compensated by hand (best-effort, like
   * `registrarConsumo`) and the original error is rethrown.
   *
   * Known concurrency gap: a line deleted between step 1 and step 4 makes the
   * row update match no rows; the movements were already appended for a line
   * that no longer exists. Same class of race as `registrarConsumo`, same fix:
   * a Postgres function doing the whole operation in one transaction.
   *
   * @throws {ApiError} 400 on invalid payload, 404 for a missing line or part,
   *   409 when the order is concluded, the new part carries an invalid price or
   *   the stock is insufficient, 500 when the ledger was adjusted but the row
   *   update failed.
   */
  async actualizarConsumo(id: number, input: unknown): Promise<ConsumoRow> {
    const data: ConsumoActualizacionInput = ConsumoActualizacionSchema.parse(input);
    const actual = await this.obtenerConsumo(id);

    // A concluded order freezes its lines too. The parent is resolved from the
    // line itself, so the caller keeps addressing the consumption by its own id.
    await this.asegurarConsumoEditable(actual.id_servicio);

    const repuestoCambiado = data.id_repuesto !== undefined && data.id_repuesto !== actual.id_repuesto;
    const cantidadCambiada = data.cantidad !== undefined && data.cantidad !== actual.cantidad;
    const cantidadFinal = data.cantidad ?? actual.cantidad;

    // Resolve the new part (and its frozen price) BEFORE touching anything.
    let repuestoNuevo: RepuestoInsumoRow | null = null;

    if (repuestoCambiado && data.id_repuesto !== undefined) {
      repuestoNuevo = await this.repuestos.obtenerPorId(data.id_repuesto);

      if (repuestoNuevo === null) {
        throw ApiError.notFound("Repuesto no encontrado", [
          `No existe un repuesto o insumo con el id ${data.id_repuesto}.`,
        ]);
      }

      if (repuestoNuevo.precio_venta < 0) {
        throw ApiError.conflict("El precio de venta del repuesto es inválido", [
          "Actualice el precio del repuesto antes de consumirlo.",
        ]);
      }
    }

    // Tope del item: solo cuando cambia la cantidad o el repuesto. Se evalúa el
    // repuesto FINAL y se excluye esta misma línea del conteo, de modo que
    // re-guardar la misma cantidad no se sume contra sí misma. Corre antes de
    // cualquier movimiento para que un rechazo no toque el inventario.
    if (cantidadCambiada || repuestoCambiado) {
      const idRepuestoFinal = repuestoNuevo !== null ? repuestoNuevo.id : actual.id_repuesto;

      await this.asegurarTopeCantidad(idRepuestoFinal, cantidadFinal, actual.id_servicio, id);
    }

    // Rules 18, 19 and 20: every SALIDA this update would append must be covered
    // by the stock as it stands right now, before any movement is written.
    if (repuestoNuevo !== null) {
      const stockNuevo = await this.inventario.stockDeRepuesto(repuestoNuevo.id);

      if (cantidadFinal > stockNuevo) {
        throw ApiError.conflict("No hay stock suficiente del repuesto", [
          `Stock disponible: ${stockNuevo}.`,
          `Cantidad solicitada: ${cantidadFinal}.`,
        ]);
      }
    } else if (cantidadCambiada && cantidadFinal > actual.cantidad) {
      const delta = cantidadFinal - actual.cantidad;
      const stockActual = await this.inventario.stockDeRepuesto(actual.id_repuesto);

      if (delta > stockActual) {
        throw ApiError.conflict("No hay stock suficiente del repuesto", [
          `Stock disponible: ${stockActual}.`,
          `Cantidad adicional solicitada: ${delta}.`,
        ]);
      }
    }

    // Ledger resync. Movements are appended before the row update; see the
    // ATOMICITY note above for why, and for the failure mode this order has.
    if (repuestoNuevo !== null) {
      const motivo = `Cambio de repuesto en consumo ${id}`;

      await this.inventario.crearMovimiento({
        id_repuesto: actual.id_repuesto,
        tipo: "ENTRADA",
        cantidad: actual.cantidad,
        motivo,
      });

      try {
        await this.inventario.crearMovimiento({
          id_repuesto: repuestoNuevo.id,
          tipo: "SALIDA",
          cantidad: cantidadFinal,
          motivo,
        });
      } catch (error) {
        // Best-effort compensation: undo the ENTRADA so the old part's stock is
        // not inflated when its counterpart SALIDA failed. Same style as
        // `registrarConsumo`: a compensation failure is logged, not thrown on
        // its own, because the original error is the one worth reporting.
        try {
          await this.inventario.crearMovimiento({
            id_repuesto: actual.id_repuesto,
            tipo: "SALIDA",
            cantidad: actual.cantidad,
            motivo: `Reversión por fallo al actualizar consumo ${id}`,
          });
        } catch (compensationError) {
          console.error(
            `[ServicioService.actualizarConsumo] Could not reverse the ENTRADA of consumo ${id} after a failed SALIDA insert`,
            compensationError
          );
        }

        throw error;
      }
    } else if (cantidadCambiada) {
      const delta = cantidadFinal - actual.cantidad;

      await this.inventario.crearMovimiento({
        id_repuesto: actual.id_repuesto,
        tipo: delta > 0 ? "SALIDA" : "ENTRADA",
        cantidad: Math.abs(delta),
        motivo: `Ajuste de cantidad en consumo ${id}`,
      });
    }

    // The ledger now reflects the final line; write the line itself.
    let actualizado: ConsumoRow | null;

    try {
      actualizado = await this.servicios.actualizarConsumo(id, {
        ...(repuestoNuevo !== null ? { id_repuesto: repuestoNuevo.id } : {}),
        ...(data.cantidad !== undefined ? { cantidad: data.cantidad } : {}),
        ...(repuestoNuevo !== null ? { precio_unitario: repuestoNuevo.precio_venta } : {}),
      });
    } catch (error) {
      // The movements are already appended; success must never hide a
      // half-applied operation, so this is surfaced as a manual-review 500.
      console.error(
        `[ServicioService.actualizarConsumo] Stock was resynced but the consumo row ${id} could not be updated`,
        error
      );

      throw ApiError.internal(
        `El consumo ${id} no pudo actualizarse después de ajustar el stock.`,
        ["El libro mayor ya refleja el cambio; revise el consumo y el stock manualmente."]
      );
    }

    return this.asegurarConsumoActualizado(actualizado, id);
  }

  /**
   * Deletes a consumption line and restores the stock it consumed.
   *
   * The delete runs first, then a compensating ENTRADA of the same quantity and
   * part is appended to the ledger, tagged with a `motivo` that points back at
   * the deleted line. The pair keeps stock synchronised with the consumption
   * lines (rule 20) without ever mutating an existing movement: the ledger stays
   * append-only, and the audit trail shows both the original SALIDA and the
   * reversion.
   *
   * ATOMICITY: no transactional RPC is available (see `registrarConsumo`), so
   * the delete and the movement are NOT a single unit. The order is deliberate:
   * deleting first means a failure to append the ENTRADA leaves the stock too
   * LOW (the line is gone but its consumption still counted), which is visible
   * and fixable by an operator. That half-applied state must NEVER be reported
   * as success, so this method answers with a 500 and a message stating the line
   * was deleted but the stock could not be restored.
   *
   * @throws {ApiError} 404 when the line does not exist, 409 when its order is
   *   concluded, 500 when the line was deleted but the compensating movement
   *   failed.
   */
  async eliminarConsumo(id: number): Promise<void> {
    const consumo = await this.obtenerConsumo(id);

    await this.asegurarConsumoEditable(consumo.id_servicio);

    const eliminado = await this.servicios.eliminarConsumo(id);

    if (!eliminado) {
      throw ApiError.notFound("Consumo no encontrado", [
        `No existe un consumo con el id ${id}.`,
      ]);
    }

    // Rule 20: the line is gone, so its stock must be returned.
    try {
      await this.inventario.crearMovimiento({
        id_repuesto: consumo.id_repuesto,
        tipo: "ENTRADA",
        cantidad: consumo.cantidad,
        motivo: `Reversión por eliminación de consumo ${id}`,
      });
    } catch (error) {
      console.error(
        `[ServicioService.eliminarConsumo] Consumo ${id} was deleted but its compensating ENTRADA failed`,
        error
      );

      throw ApiError.internal(
        `El consumo ${id} fue eliminado, pero no se pudo restaurar el stock del repuesto ${consumo.id_repuesto}.`,
        [
          "El stock quedó por debajo de su valor real; corríjalo manualmente con un movimiento de entrada.",
        ]
      );
    }
  }

  /**
   * One consumption line.
   *
   * @throws {ApiError} 404 when the line does not exist.
   */
  async obtenerConsumo(id: number): Promise<ConsumoRow> {
    const consumo = await this.servicios.obtenerConsumoPorId(id);

    if (consumo === null) {
      throw ApiError.notFound("Consumo no encontrado", [
        `No existe un consumo con el id ${id}.`,
      ]);
    }

    return consumo;
  }

  /**
   * Validates an optional appointment link.
   *
   * The order must reference an existing appointment, and that appointment must
   * belong to the same vehicle as the order: linking a visit from another car
   * would show that car's work under the wrong customer.
   *
   * @returns the `id_cita` to persist, or `null` when there is no link.
   * @throws {ApiError} 404 for an unknown appointment, 400 on a vehicle mismatch.
   */
  private async resolverIdCita(
    idCita: number | null | undefined,
    idVehiculo: number
  ): Promise<number | null> {
    if (idCita == null) {
      return null;
    }

    const cita = await this.citas.obtenerPorId(idCita);

    if (cita === null) {
      throw ApiError.notFound("Visita no encontrada", [
        `No existe una visita con el id ${idCita}.`,
      ]);
    }

    if (cita.id_vehiculo !== idVehiculo) {
      throw ApiError.badRequest("La visita no corresponde a ese vehículo", [
        `La visita ${idCita} pertenece al vehículo ${cita.id_vehiculo}, no al ${idVehiculo}.`,
      ]);
    }

    return cita.id;
  }

  /** Rejects an `id_vehiculo` that does not match an existing vehicle. */
  private async asegurarVehiculoExiste(idVehiculo: number): Promise<void> {
    const vehiculo = await this.vehiculos.obtenerPorId(idVehiculo);

    if (vehiculo === null) {
      throw ApiError.notFound("Vehículo no encontrado", [
        `No existe un vehículo con el id ${idVehiculo}.`,
      ]);
    }
  }

  /**
   * Rejects any mutation on a concluded order.
   *
   * Closing freezes the commercial record: labor, time and materials must not
   * change while the order is concluded, or a receipt printed earlier would stop
   * matching it. Reopen first through `reabrir`.
   *
   * @throws {ApiError} 409 when the order is concluded.
   */
  private asegurarNoConcluida(servicio: ServicioMecanicoRow): void {
    if (servicio.concluido_at != null) {
      throw ApiError.conflict("La orden de servicio está concluida. Reabrila para modificarla.");
    }
  }

  /**
   * Loads the parent order of a consumption and rejects it when concluded.
   *
   * Consumption routes address the line by its own id, so the parent has to be
   * resolved before the freeze can be enforced.
   */
  private async asegurarConsumoEditable(idServicio: number): Promise<void> {
    this.asegurarNoConcluida(await this.obtener(idServicio));
  }

  /**
   * Rejects a consumption that would push the order's running total for a part
   * above its configured `cantidad_maxima`.
   *
   * The limit is per CATALOGUE ITEM and measured over the WHOLE order: it sums
   * every `consumo` line of the order that references the same `id_repuesto`,
   * which is why two lines that individually fit can still add up to a
   * rejection. `excluirConsumoId` skips the line being edited, so raising a line
   * to exactly the limit is not blocked by its own already-counted quantity.
   *
   * A part with `cantidad_maxima == null` is unlimited. A missing part returns
   * silently: the caller has already answered its 404, and this helper must never
   * pre-empt or reorder that check.
   *
   * @throws {ApiError} 409 when the resulting total would exceed the limit.
   */
  private async asegurarTopeCantidad(
    idRepuesto: number,
    cantidadNueva: number,
    idServicio: number,
    excluirConsumoId?: number
  ): Promise<void> {
    const repuesto = await this.repuestos.obtenerPorId(idRepuesto);

    if (repuesto === null || repuesto.cantidad_maxima == null) {
      return;
    }

    const consumos = await this.servicios.listarConsumos(idServicio);
    const yaUsado = consumos
      .filter((consumo) => consumo.id_repuesto === idRepuesto && consumo.id !== excluirConsumoId)
      .reduce((total, consumo) => total + consumo.cantidad, 0);

    if (yaUsado + cantidadNueva > repuesto.cantidad_maxima) {
      throw ApiError.conflict(
        `No podés usar más de ${repuesto.cantidad_maxima} de "${repuesto.nombre}" en esta orden`,
        [
          `Tope por orden: ${repuesto.cantidad_maxima}.`,
          `Ya usado en esta orden: ${yaUsado}.`,
          `Cantidad solicitada: ${cantidadNueva}.`,
        ]
      );
    }
  }

  /**
   * Persists a closure transition.
   *
   * Narrows the repository's nullable result to a row; the id was already checked
   * by the caller, so a `null` here can only mean the row vanished mid-request.
   */
  private async guardarCierre(
    id: number,
    data: Pick<ServicioMecanicoUpdate, "concluido_at" | "concluido_por">
  ): Promise<ServicioMecanicoRow> {
    const actualizado = await new CerrarOrdenServicio(this.servicios).ejecutar(id, data);

    if (actualizado === null) {
      throw ApiError.notFound("Servicio no encontrado", [
        `No existe un servicio con el id ${id}.`,
      ]);
    }

    return actualizado;
  }

  /** Narrows a nullable repository result to a row, or raises 404. */
  private asegurarConsumoActualizado(consumo: ConsumoRow | null, id: number): ConsumoRow {
    if (consumo === null) {
      throw ApiError.notFound("Consumo no encontrado", [
        `No existe un consumo con el id ${id}.`,
      ]);
    }

    return consumo;
  }
}
