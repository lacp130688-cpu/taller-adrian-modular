/**
 * Business rules for `repuesto_insumo`, the parts and consumables catalogue.
 *
 * Added on top of the five services the spec listed, because
 * `RepuestoRepository` exists and the catalogue has its own endpoints: without
 * this service the routes would have to talk to a repository directly, which
 * would break the layering the whole design is built on.
 */
import type { RepuestoRepositoryPort } from "@/inventario/domain/ports/repuesto-inventario";
import { SupabaseRepuestoRepository } from "@/inventario/infrastructure/repositories/supabase-repuesto-inventario.adapter";
import { ApiError } from "@/infrastructure/core/errors/api-error";
import type { Paginado } from "@/infrastructure/persistence";
import type { RepuestoInsumoRow } from "@/infrastructure/core/supabase/types";
import type { TipoRepuesto } from "@/types/api";
import type { PaginationParams } from "@/infrastructure/helpers/utils/pagination";
import {
  RepuestoInsumoCreateSchema,
  RepuestoInsumoUpdateSchema,
  type RepuestoInsumoCreateInput,
  type RepuestoInsumoUpdateInput,
} from "@/infrastructure/helpers/validations";

/** Port shape shared by the service, its adapter and contract doubles. */
export type RepuestoPuerto = RepuestoRepositoryPort;

export class RepuestoService {
  private readonly repuestos: RepuestoPuerto;

  constructor(repositorio: RepuestoPuerto = new SupabaseRepuestoRepository()) {
    this.repuestos = repositorio;
  }

  /** Page of catalogue items, alphabetical, optionally filtered by category. */
  async listar(paginacion: PaginationParams, tipo?: TipoRepuesto): Promise<Paginado<RepuestoInsumoRow>> {
    return this.repuestos.listar({ from: paginacion.from, to: paginacion.to }, tipo);
  }

  /**
   * One catalogue item.
   *
   * @throws {ApiError} 404 when it does not exist.
   */
  async obtener(id: number): Promise<RepuestoInsumoRow> {
    const repuesto = await this.repuestos.obtenerPorId(id);

    if (repuesto === null) {
      throw ApiError.notFound("Repuesto no encontrado", [
        `No existe un repuesto o insumo con el id ${id}.`,
      ]);
    }

    return repuesto;
  }

  /**
   * Creates a catalogue item.
   *
   * Rules 13 and 16 - the closed `tipo` set and the non-negative prices - are
   * enforced by `RepuestoInsumoCreateSchema`. A duplicate name is rejected with
   * 409 as a courtesy: the assumed schema has no unique index on `nombre`, so
   * unlike `placa` this is not backed by the database.
   *
   * @throws {ApiError} 400 on schema violation, 409 for a duplicate name.
   */
  async crear(input: unknown): Promise<RepuestoInsumoRow> {
    const data: RepuestoInsumoCreateInput = RepuestoInsumoCreateSchema.parse(input);

    await this.asegurarNombreUnico(data.nombre, undefined);

    return this.repuestos.crear({
      nombre: data.nombre,
      tipo: data.tipo,
      marca: data.marca ?? null,
      unidad_medida: data.unidad_medida ?? null,
      stock_minimo: data.stock_minimo,
      precio_compra: data.precio_compra,
      precio_venta: data.precio_venta,
      cantidad_maxima: data.cantidad_maxima ?? null,
    });
  }

  /**
   * Updates a catalogue item.
   *
   * Changing `precio_venta` here does NOT touch historical consumptions: they
   * carry their own frozen `consumo.precio_unitario` (rules 21, 22).
   *
   * @throws {ApiError} 400 on schema violation, 404 when missing, 409 for a
   *   duplicate name.
   */
  async actualizar(id: number, input: unknown): Promise<RepuestoInsumoRow> {
    const data: RepuestoInsumoUpdateInput = RepuestoInsumoUpdateSchema.parse(input);

    const actual = await this.obtener(id);

    this.asegurarPreciosOrdenados(actual, data);

    if (data.nombre !== undefined) {
      await this.asegurarNombreUnico(data.nombre, id);
    }

    const actualizado = await this.repuestos.actualizar(id, {
      ...(data.nombre !== undefined ? { nombre: data.nombre } : {}),
      ...(data.tipo !== undefined ? { tipo: data.tipo } : {}),
      ...(data.marca !== undefined ? { marca: data.marca } : {}),
      ...(data.unidad_medida !== undefined ? { unidad_medida: data.unidad_medida } : {}),
      ...(data.stock_minimo !== undefined ? { stock_minimo: data.stock_minimo } : {}),
      ...(data.precio_compra !== undefined ? { precio_compra: data.precio_compra ?? undefined } : {}),
      ...(data.precio_venta !== undefined ? { precio_venta: data.precio_venta } : {}),
      ...(data.cantidad_maxima !== undefined ? { cantidad_maxima: data.cantidad_maxima } : {}),
    });

    if (actualizado === null) {
      throw ApiError.notFound("Repuesto no encontrado", [
        `No existe un repuesto o insumo con el id ${id}.`,
      ]);
    }

    return actualizado;
  }

  /**
   * Deletes a catalogue item. HARD delete.
   *
   * The assumed schema has no soft-delete column, so the deletion is physical and
   * protected by the foreign keys: `consumo.id_repuesto` and
   * `movimiento_inventario.id_repuesto` reference this row, so an item with any
   * history cannot be removed - the database raises `23503` and
   * `handleApiError` answers 409. That is what keeps rule 23 true: history is
   * never broken, because the parent row cannot vanish while children point at
   * it. Deleting only ever removes an item that was never used.
   *
   * @throws {ApiError} 404 when the item does not exist.
   */
  async eliminar(id: number): Promise<void> {
    await this.obtener(id);

    const eliminado = await this.repuestos.eliminar(id);

    if (!eliminado) {
      throw ApiError.notFound("Repuesto no encontrado", [
        `No existe un repuesto o insumo con el id ${id}.`,
      ]);
    }
  }

  /** Stock ledger entries of a single part. 404 when the part does not exist. */
  async listarMovimientos(idRepuesto: number) {
    await this.obtener(idRepuesto);

    return this.repuestos.listarMovimientos(idRepuesto);
  }

  /**
   * Enforces the price pair against the merged row.
   *
   * The schema only sees the payload; on a PATCH one of the two prices may be
   * absent, so the missing half comes from the stored row. The rule is absolute:
   * the buying price must be at least 1 and strictly below the selling price.
   *
   * @throws {ApiError} 400 when the pair violates either half of the rule.
   */
  private asegurarPreciosOrdenados(
    actual: RepuestoInsumoRow,
    data: RepuestoInsumoUpdateInput
  ): void {
    const compra = data.precio_compra ?? actual.precio_compra;
    const venta = data.precio_venta ?? actual.precio_venta;

    if (compra < 1) {
      throw ApiError.badRequest("El precio de compra debe ser mayor o igual a 1", [
        `Precio de compra: ${compra}.`,
      ]);
    }

    if (compra >= venta) {
      throw ApiError.badRequest(
        "El precio de venta debe ser mayor que el precio de compra",
        [`Precio de compra: ${compra}. Precio de venta: ${venta}.`]
      );
    }
  }

  /** Rejects a name already taken by a different catalogue item. */
  private async asegurarNombreUnico(nombre: string, idExcluido: number | undefined): Promise<void> {
    const existente = await this.repuestos.obtenerPorNombre(nombre, idExcluido);

    if (existente !== null) {
      throw ApiError.conflict("El nombre del repuesto ya está registrado", [
        `Ya existe un repuesto o insumo llamado ${nombre}.`,
      ]);
    }
  }
}
