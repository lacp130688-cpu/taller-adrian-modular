/**
 * Data access for `repuesto_insumo`, the parts and consumables catalogue.
 *
 * Stock is NOT read or written here: it is derived from the
 * `movimiento_inventario` ledger, which lives in `inventario.repository.ts`. A
 * price change through `actualizar` therefore cannot touch historical
 * consumptions, because consumptions store their own frozen `precio_unitario`.
 */
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { TipoRepuesto } from "@/types/api";
import type {
  MovimientoInventarioRow,
  RepuestoInsumoInsert,
  RepuestoInsumoRow,
  RepuestoInsumoUpdate,
} from "@/lib/supabase/types";

import {
  assertNoError,
  assertRows,
  assertSingle,
  escapeLike,
  type Paginado,
  type RangoPaginado,
} from "@/infrastructure/persistence/shared";

export class RepuestoRepository {
  /**
   * Page of catalogue items, alphabetical.
   *
   * `tipo` narrows the page to a single category. The filter is applied before
   * `.range(...)` on purpose: paginating first and filtering afterwards would
   * return partial pages.
   */
  async listar(rango?: RangoPaginado, tipo?: TipoRepuesto): Promise<Paginado<RepuestoInsumoRow>> {
    const supabase = getSupabaseAdmin();

    let query = supabase
      .from("repuesto_insumo")
      .select("*", { count: "exact" })
      .order("nombre", { ascending: true });

    if (tipo !== undefined) {
      query = query.eq("tipo", tipo);
    }

    if (rango !== undefined && rango.from !== null && rango.to !== null) {
      query = query.range(rango.from, rango.to);
    }

    const { data, count, error } = await query;

    return { data: assertRows({ data, error }), total: count ?? 0 };
  }

  /** Single catalogue item by id, or `null` when it does not exist. */
  async obtenerPorId(id: number): Promise<RepuestoInsumoRow | null> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("repuesto_insumo")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    return assertNoError({ data, error });
  }

  /**
   * Case-insensitive name lookup, used to keep names unique in practice.
   *
   * The assumed schema has no unique index on `nombre`, so this is a courtesy
   * check driven by the service, not a database guarantee.
   */
  async obtenerPorNombre(nombre: string, idExcluido?: number): Promise<RepuestoInsumoRow | null> {
    const supabase = getSupabaseAdmin();

    let query = supabase.from("repuesto_insumo").select("*").ilike("nombre", nombre);

    if (idExcluido !== undefined) {
      query = query.neq("id", idExcluido);
    }

    const { data, error } = await query.limit(1).maybeSingle();

    return assertNoError({ data, error });
  }

  /** Persists a catalogue item and returns the stored row. */
  async crear(data: RepuestoInsumoInsert): Promise<RepuestoInsumoRow> {
    const supabase = getSupabaseAdmin();

    const { data: row, error } = await supabase
      .from("repuesto_insumo")
      .insert(data)
      .select("*")
      .single();

    return assertSingle({ data: row, error });
  }

  /**
   * Updates a catalogue item. Returns `null` when the id does not exist.
   *
   * Only the catalogue row is touched: historical consumptions keep the unit
   * price that was frozen when they were recorded.
   */
  async actualizar(id: number, data: RepuestoInsumoUpdate): Promise<RepuestoInsumoRow | null> {
    const supabase = getSupabaseAdmin();

    const { data: row, error } = await supabase
      .from("repuesto_insumo")
      .update(data)
      .eq("id", id)
      .select("*")
      .maybeSingle();

    return assertNoError({ data: row, error });
  }

  /**
   * Hard delete. Returns `false` when no row matched.
   *
   * Blocked with `23503` while consumptions or movements reference the item, in
   * which case `handleApiError` answers 409. See `RepuestoService.eliminar`.
   */
  async eliminar(id: number): Promise<boolean> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("repuesto_insumo")
      .delete()
      .eq("id", id)
      .select("id");

    return assertRows({ data, error }).length > 0;
  }

  /** Total number of catalogue items. */
  async contar(): Promise<number> {
    const supabase = getSupabaseAdmin();

    const { count, error } = await supabase
      .from("repuesto_insumo")
      .select("*", { count: "exact", head: true });

    return assertNoError({ data: count, error }) ?? 0;
  }

  /**
   * Stock ledger entries of a single part.
   *
   * `movimiento_inventario` is an append-only audit log, so this is a read for
   * the detail views, never a mutation path.
   */
  async listarMovimientos(idRepuesto: number): Promise<MovimientoInventarioRow[]> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("movimiento_inventario")
      .select("*")
      .eq("id_repuesto", idRepuesto)
      .order("fecha", { ascending: false })
      .order("id", { ascending: true });

    return assertRows({ data, error });
  }

  /** Catalogue items whose name contains the given fragment. */
  async buscarPorNombre(fragmento: string): Promise<RepuestoInsumoRow[]> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("repuesto_insumo")
      .select("*")
      .ilike("nombre", `%${escapeLike(fragmento)}%`)
      .order("nombre", { ascending: true });

    return assertRows({ data, error });
  }
}
