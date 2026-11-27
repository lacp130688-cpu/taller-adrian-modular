/**
 * Business rules for inventory.
 *
 * Everything here derives from one decision: stock is NOT stored. It is
 * `sum(ENTRADA) - sum(SALIDA)` over `movimiento_inventario`, computed with
 * `calcularStockActual` from `lib/utils/stock.ts` (rule 17). That makes a lost
 * update harmless - nothing to lose - and makes an out-of-band edit of the
 * catalogue impossible to mistake for a stock change.
 */
import { ConsultarStock } from "@/inventario/application/use-cases/consultar-stock";
import type { FiltroMovimientos, Paginado } from "@/inventario/domain/entities/repuesto-inventario";
import type {
  InventarioRepositoryPort,
  RepuestoRepositoryPort,
} from "@/inventario/domain/ports/repuesto-inventario";
import {
  SupabaseInventarioRepository,
  SupabaseRepuestoRepository,
} from "@/inventario/infrastructure/repositories/supabase-repuesto-inventario.adapter";
import { ApiError } from "@/infrastructure/core/errors/api-error";
import type { MovimientoInventarioRow, RepuestoInsumoRow } from "@/infrastructure/core/supabase/types";
import type { PaginationParams } from "@/infrastructure/helpers/utils/pagination";
import { calcularStockActual, esStockBajo, type StockMovement } from "@/infrastructure/helpers/utils/stock";
import { TIPOS_MOVIMIENTO } from "@/types/api";
import { MovimientoInventarioCreateSchema } from "@/infrastructure/helpers/validations";

/**
 * A catalogue item enriched with its derived stock.
 *
 * This is the shape every inventory read returns, so a client never has to
 * assemble it from two calls.
 */
export interface RepuestoConStock {
  id_repuesto: number;
  nombre: string;
  tipo: RepuestoInsumoRow["tipo"];
  marca: string | null;
  unidad_medida: string | null;
  stock_minimo: number;
  precio_compra: number;
  precio_venta: number;
  /** Derived from the ledger. Never persisted. */
  stock_actual: number;
  /** `stock_actual <= stock_minimo`: the part needs reordering (rules 17, 18). */
  stock_bajo: boolean;
}

/**
 * Movement payload without the direction.
 *
 * `registrarEntrada` / `registrarSalida` decide the direction themselves, so
 * `tipo` is removed from the client payload. It is still accepted and checked
 * when present, so a client that sends `{ tipo: "SALIDA" }` to the ENTRADA
 * endpoint gets a 400 explaining the mismatch instead of a silently inverted
 * stock movement.
 */
const MovimientoSinTipoSchema = MovimientoInventarioCreateSchema.omit({ tipo: true });

/** Port shapes shared by the service, its adapters and contract doubles. */
export type InventarioPuerto = InventarioRepositoryPort;
type RepuestoPuerto = RepuestoRepositoryPort;

export class InventarioService {
  private readonly inventario: InventarioPuerto;
  private readonly repuestos: RepuestoPuerto;
  private readonly consultarStock: ConsultarStock;

  constructor(
    inventario: InventarioPuerto = new SupabaseInventarioRepository(),
    repuestos: RepuestoPuerto = new SupabaseRepuestoRepository()
  ) {
    this.inventario = inventario;
    this.repuestos = repuestos;
    this.consultarStock = new ConsultarStock(inventario);
  }

  /**
   * Every catalogue item with its current stock and its reorder flag.
   *
   * The ledger is read once and grouped by part, instead of one query per part:
   * N+1 queries on a catalogue of a few hundred items is the difference between a
   * fast inventory screen and a slow one.
   */
  async listar(): Promise<RepuestoConStock[]> {
    const { repuestos, movimientos } = await this.consultarStock.catalogoConLedger();

    const movimientosPorRepuesto = new Map<number, StockMovement[]>();

    for (const movimiento of movimientos) {
      const lista = movimientosPorRepuesto.get(movimiento.id_repuesto);

      if (lista === undefined) {
        movimientosPorRepuesto.set(movimiento.id_repuesto, [
          { tipo: movimiento.tipo, cantidad: movimiento.cantidad },
        ]);
      } else {
        lista.push({ tipo: movimiento.tipo, cantidad: movimiento.cantidad });
      }
    }

    return repuestos.data.map((repuesto) => this.construirFicha(repuesto, movimientosPorRepuesto));
  }

  /**
   * One part with its derived stock.
   *
   * @throws {ApiError} 404 when the part does not exist.
   */
  async stockRepuesto(idRepuesto: number): Promise<RepuestoConStock> {
    const repuesto = await this.repuestos.obtenerPorId(idRepuesto);

    if (repuesto === null) {
      throw ApiError.notFound("Repuesto no encontrado", [
        `No existe un repuesto o insumo con el id ${idRepuesto}.`,
      ]);
    }

    // The balance is read straight from the ledger instead of rebuilding the whole
    // snapshot: this endpoint only ever needs one part.
    return this.construirFicha(repuesto, new Map(), await this.consultarStock.deRepuesto(idRepuesto));
  }

  /** Page of ledger entries, optionally restricted to a single part. */
  async listarMovimientos(
    paginacion: PaginationParams,
    idRepuesto?: number
  ): Promise<Paginado<MovimientoInventarioRow>> {
    const filtro: FiltroMovimientos = {
      rango: { from: paginacion.from, to: paginacion.to },
      ...(idRepuesto !== undefined ? { idRepuesto } : {}),
    };

    return this.inventario.listarMovimientos(filtro);
  }

  /**
   * Appends an ENTRADA to the ledger.
   *
   * Rules 13 and 15 are enforced by `MovimientoInventarioCreateSchema`: the part
   * id is a positive integer, `cantidad > 0`, and the schema is `.strict()` so a
   * client cannot smuggle in a `precio` the ledger does not have. Rule 14 (only
   * ENTRADA or SALIDA) is enforced by `comprobarTipo`, which also rejects a
   * `tipo` that contradicts the endpoint.
   *
   * There is no stock ceiling to enforce: an ENTRADA can only ever raise stock.
   *
   * @throws {ApiError} 400 on an invalid payload or a type mismatch, 404 for an
   *   unknown part.
   */
  async registrarEntrada(input: unknown): Promise<MovimientoInventarioRow> {
    const data = this.validarMovimiento(input, "ENTRADA");

    await this.asegurarRepuestoExiste(data.id_repuesto);

    return this.inventario.crearMovimiento({
      id_repuesto: data.id_repuesto,
      tipo: "ENTRADA",
      cantidad: data.cantidad,
      ...(data.fecha === undefined ? {} : { fecha: data.fecha }),
    });
  }

  /**
   * Appends a SALIDA to the ledger.
   *
   * Order of the checks matters:
   *   1. the payload is valid, so `cantidad > 0` (rules 11, 15) - a zero or
   *      negative quantity is a 400, not a stock decision;
   *   2. the part exists;
   *   3. `tipo` matches the endpoint, when the client sent one;
   *   4. `cantidad <= stock_actual` (rules 18, 19), otherwise 409.
   *
   * Because stock is derived from the ledger and never stored, "jamas stock
   * negativo" (rule 18) holds by construction: the only way to subtract is to
   * append a SALIDA, and step 4 blocks any SALIDA larger than the current
   * balance.
   *
   * Concurrency: the balance is read and then written without a lock, so two
   * simultaneous SALIDAs can both pass step 4 and oversell. The single correct
   * fix is a transactional Postgres function; see
   * `ServicioService.registrarConsumo` for the same trade-off spelled out.
   *
   * @throws {ApiError} 400 on an invalid payload or a type mismatch, 404 for an
   *   unknown part, 409 when the stock is insufficient.
   */
  async registrarSalida(input: unknown): Promise<MovimientoInventarioRow> {
    const data = this.validarMovimiento(input, "SALIDA");

    await this.asegurarRepuestoExiste(data.id_repuesto);

    const stockActual = await this.consultarStock.deRepuesto(data.id_repuesto);

    if (data.cantidad > stockActual) {
      throw ApiError.conflict("No hay stock suficiente del repuesto", [
        `Stock disponible: ${stockActual}.`,
        `Cantidad solicitada: ${data.cantidad}.`,
      ]);
    }

    return this.inventario.crearMovimiento({
      id_repuesto: data.id_repuesto,
      tipo: "SALIDA",
      cantidad: data.cantidad,
      ...(data.fecha === undefined ? {} : { fecha: data.fecha }),
    });
  }

  /**
   * Builds a catalogue row into the stock-enriched shape.
   *
   * `stockMinimo` is nullable in the assumed DDL, so it is normalised to `0`
   * here: `esStockBajo` compares with `<=`, and a part with no threshold
   * configured should not be reported as understocked at every quantity.
   */
  private construirFicha(
    repuesto: RepuestoInsumoRow,
    movimientosPorRepuesto: Map<number, StockMovement[]>,
    stockActual?: number
  ): RepuestoConStock {
    const stockMinimo = repuesto.stock_minimo ?? 0;
    const stock =
      stockActual ??
      calcularStockActual(movimientosPorRepuesto.get(repuesto.id) ?? []);

    return {
      id_repuesto: repuesto.id,
      nombre: repuesto.nombre,
      tipo: repuesto.tipo,
      marca: repuesto.marca,
      unidad_medida: repuesto.unidad_medida,
      stock_minimo: stockMinimo,
      precio_compra: repuesto.precio_compra,
      precio_venta: repuesto.precio_venta,
      stock_actual: stock,
      stock_bajo: esStockBajo(stock, stockMinimo),
    };
  }

  /**
   * Validates a movement payload for a direction-specific endpoint.
   *
   * The `tipo` check runs BEFORE the schema on purpose: `MovimientoInventarioCreateSchema`
   * is `.strict()` and it still knows about `tipo`, so parsing first would reject
   * `{ tipo: "SALIDA" }` sent to the ENTRADA endpoint as an unknown-key error
   * instead of the much clearer "this endpoint registers ENTRADA movements".
   *
   * Absent `tipo` is fine - the endpoint already implies the direction. Present
   * and different is a client bug worth a 400, because the alternative is a
   * movement in the opposite direction to the one the user asked for.
   */
  private validarMovimiento(input: unknown, esperado: "ENTRADA" | "SALIDA") {
    this.comprobarTipo(input, esperado);

    // `tipo` is stripped before parsing so a matching value does not trip the
    // strict "unrecognised key" rule of the schema that had it omitted.
    const payload =
      typeof input === "object" && input !== null
        ? Object.fromEntries(
            Object.entries(input as Record<string, unknown>).filter(([clave]) => clave !== "tipo")
          )
        : input;

    return MovimientoSinTipoSchema.parse(payload);
  }

  /** Rejects a `tipo` that contradicts the endpoint being called. */
  private comprobarTipo(input: unknown, esperado: "ENTRADA" | "SALIDA"): void {
    if (typeof input !== "object" || input === null) {
      return;
    }

    const tipo = (input as { tipo?: unknown }).tipo;

    if (tipo === undefined || tipo === null) {
      return;
    }

    if (tipo !== esperado) {
      throw ApiError.badRequest("Tipo de movimiento incorrecto", [
        `Este endpoint registra movimientos de tipo ${esperado}.`,
        `Tipos válidos: ${TIPOS_MOVIMIENTO.join(", ")}.`,
      ]);
    }
  }

  /** Rejects an `id_repuesto` that does not match an existing catalogue item. */
  private async asegurarRepuestoExiste(idRepuesto: number): Promise<void> {
    const repuesto = await this.repuestos.obtenerPorId(idRepuesto);

    if (repuesto === null) {
      throw ApiError.notFound("Repuesto no encontrado", [
        `No existe un repuesto o insumo con el id ${idRepuesto}.`,
      ]);
    }
  }
}
