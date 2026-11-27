/**
 * Data access for `vehiculo`.
 *
 * The model year is written to the column `anio` (not `year`) in every query and
 * in every insert/update payload. That spelling is a spec rule, so it is
 * centralised here rather than spread across call sites.
 *
 * See `cliente.repository.ts` for why composed reads use two queries instead of
 * PostgREST embeds.
 */
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type {
  CitaMecanicaRow,
  ServicioMecanicoRow,
  VehiculoInsert,
  VehiculoRow,
  VehiculoUpdate,
} from "@/lib/supabase/types";

import {
  assertNoError,
  assertRows,
  assertSingle,
  escapeLike,
  normalizarTerminoBusqueda,
  type Paginado,
  type RangoPaginado,
} from "@/infrastructure/persistence/shared";
import type { ConsumoConRepuesto } from "@/servicio/infrastructure/persistence/servicio.repository";

/** Vehicle with its full workshop history. */
export interface VehiculoConHistorial {
  vehiculo: VehiculoRow;
  citas: CitaMecanicaRow[];
  servicios: ServicioMecanicoRow[];
  /** Materials consumed by the service orders above (with the part name). */
  consumos: ConsumoConRepuesto[];
}

export class VehiculoRepository {
  /**
   * Page of vehicles, ordered by id and optionally searched by plate or owner.
   *
   * `buscar` is a SERVER-SIDE filter: the admin table is paginated, so filtering
   * the rows already in the browser would only ever find vehicles on the current
   * page. Both the page window and the exact `count` are computed after the
   * filter, so `total` describes the whole filtered set.
   *
   * An owner is resolved in a separate `cliente` query (nombres/apellidos), and
   * its ids are folded into the same PostgREST `or(...)` as the plate predicate.
   * When no owner matches, the `id_cliente.in.(...)` branch is omitted entirely
   * instead of emitting an empty `in()`; when there is no term, no filter is
   * added at all. Both patterns are escaped, so `%`, `_`, `\` and the comma that
   * separates `or(...)` conditions are matched literally.
   */
  async listar(rango?: RangoPaginado, buscar?: string): Promise<Paginado<VehiculoRow>> {
    const supabase = getSupabaseAdmin();

    let query = supabase.from("vehiculo").select("*", { count: "exact" }).order("id", {
      ascending: true,
    });

    const termino = normalizarTerminoBusqueda(buscar);

    if (termino !== null) {
      const patron = escapeLike(termino);
      const patronO = patron.replace(/,/g, "\\,");

      const { data: clientes, error: errorClientes } = await supabase
        .from("cliente")
        .select("id")
        .or(`nombres.ilike.%${patronO}%,apellidos.ilike.%${patronO}%`);

      const idsClientes = assertRows({ data: clientes, error: errorClientes }).map(
        (cliente) => cliente.id
      );

      const porPlaca = `placa.ilike.%${patronO}%`;
      const porDueno =
        idsClientes.length > 0 ? `,id_cliente.in.(${idsClientes.join(",")})` : "";

      query = query.or(`${porPlaca}${porDueno}`);
    }

    if (rango !== undefined && rango.from !== null && rango.to !== null) {
      query = query.range(rango.from, rango.to);
    }

    const { data, count, error } = await query;

    return { data: assertRows({ data, error }), total: count ?? 0 };
  }

  /** Single vehicle by id, or `null` when it does not exist. */
  async obtenerPorId(id: number): Promise<VehiculoRow | null> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase.from("vehiculo").select("*").eq("id", id).maybeSingle();

    return assertNoError({ data, error });
  }

  /**
   * Ids of every vehicle whose plate CONTAINS the given fragment.
   *
   * This is the search counterpart of {@link obtenerPorPlaca}, which matches the
   * whole plate because it exists to detect a duplicate. Here the admin types a
   * partial plate ("ABC") and expects every vehicle that carries it, so the
   * pattern is wrapped in `%...%`.
   *
   * Returns ids only, never rows: the caller feeds them into
   * `CitaRepository.listar({ idsVehiculo })`, which already knows how to filter
   * appointments by vehicle. Returning rows would duplicate what that filter
   * does and risk the two drifting apart.
   *
   * An empty result is a legitimate answer ("no plate matches"), not an error.
   * The term is escaped so `%` in a plate is matched literally.
   */
  async idsPorPlacaParcial(placa: string): Promise<number[]> {
    const supabase = getSupabaseAdmin();

    const patron = escapeLike(placa.trim());

    const { data, error } = await supabase
      .from("vehiculo")
      .select("id")
      .ilike("placa", `%${patron}%`);

    return assertRows({ data, error }).map((fila) => fila.id);
  }

  /**
   * Plate lookup for the uniqueness rule.
   *
   * `ilike` makes the check case-insensitive, which is what a user expects from
   * a plate ("ABC123" and "abc123" are the same plate). `idExcluido` lets the
   * update path ignore the row being edited, so re-saving a vehicle without
   * changing its plate is not a self-conflict.
   */  async obtenerPorPlaca(placa: string, idExcluido?: number): Promise<VehiculoRow | null> {
    const supabase = getSupabaseAdmin();

    let query = supabase.from("vehiculo").select("*").ilike("placa", placa);

    if (idExcluido !== undefined) {
      query = query.neq("id", idExcluido);
    }

    const { data, error } = await query.limit(1).maybeSingle();

    return assertNoError({ data, error });
  }

  /** Vehicles owned by a customer. Used by the customer detail endpoints. */
  async obtenerPorCliente(idCliente: number): Promise<VehiculoRow[]> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("vehiculo")
      .select("*")
      .eq("id_cliente", idCliente)
      .order("id", { ascending: true });

    return assertRows({ data, error });
  }

  /**
   * Page of vehicles owned by ONE customer - the data behind
   * `GET /api/mis-vehiculos`.
   *
   * Kept separate from {@link listar} on purpose: that method answers "every
   * vehicle in the workshop" for the admin screen, and mixing an optional
   * customer filter into it would let a filter be forgotten. The `id_cliente`
   * predicate is the whole security boundary of this endpoint, so it lives in a
   * query where it cannot be omitted.
   */
  async listarPorCliente(idCliente: number, rango: RangoPaginado): Promise<Paginado<VehiculoRow>> {
    const supabase = getSupabaseAdmin();

    let query = supabase
      .from("vehiculo")
      .select("*", { count: "exact" })
      .eq("id_cliente", idCliente)
      .order("id", { ascending: true });

    if (rango.from !== null && rango.to !== null) {
      query = query.range(rango.from, rango.to);
    }

    const { data, count, error } = await query;

    return { data: assertRows({ data, error }), total: count ?? 0 };
  }

  /** Persists a vehicle and returns the stored row. */
  async crear(data: VehiculoInsert): Promise<VehiculoRow> {
    const supabase = getSupabaseAdmin();

    const { data: row, error } = await supabase.from("vehiculo").insert(data).select("*").single();

    return assertSingle({ data: row, error });
  }

  /** Updates a vehicle. Returns `null` when the id does not exist. */
  async actualizar(id: number, data: VehiculoUpdate): Promise<VehiculoRow | null> {
    const supabase = getSupabaseAdmin();

    const { data: row, error } = await supabase
      .from("vehiculo")
      .update(data)
      .eq("id", id)
      .select("*")
      .maybeSingle();

    return assertNoError({ data: row, error });
  }

  /** Hard delete. Returns `false` when no row matched. *
   *
   * A `23503` when the vehicle still has appointments or service orders is
   * rethrown for `handleApiError` to map to 409. See `VehiculoService.eliminar`
   * for the deletion strategy.
   */
  async eliminar(id: number): Promise<boolean> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase.from("vehiculo").delete().eq("id", id).select("id");

    return assertRows({ data, error }).length > 0;
  }

  /** Total number of vehicles. */
  async contar(): Promise<number> {
    const supabase = getSupabaseAdmin();

    const { count, error } = await supabase
      .from("vehiculo")
      .select("*", { count: "exact", head: true });

    return assertNoError({ data: count, error }) ?? 0;
  }

  /**
   * Vehicle with its appointments, service orders and the materials those
   * orders consumed.
   *
   * Consumptions are resolved through the service orders of this vehicle, so the
   * `servicio_mecanico` query has to run before the `consumo` one. A vehicle
   * with no service orders short-circuits to an empty consumption list instead
   * of issuing `IN ()`.
   */
  async obtenerConHistorial(id: number): Promise<VehiculoConHistorial | null> {
    const supabase = getSupabaseAdmin();

    const vehiculo = await this.obtenerPorId(id);

    if (vehiculo === null) {
      return null;
    }

    const [citasResult, serviciosResult] = await Promise.all([
      supabase
        .from("cita_mecanica")
        .select("*")
        .eq("id_vehiculo", id)
        .order("fecha", { ascending: false }),
      supabase
        .from("servicio_mecanico")
        .select("*")
        .eq("id_vehiculo", id)
        .order("fecha", { ascending: false }),
    ]);

    const citas = assertRows({ data: citasResult.data, error: citasResult.error });
    const servicios = assertRows({ data: serviciosResult.data, error: serviciosResult.error });
    const servicioIds = servicios.map((servicio) => servicio.id);

    if (servicioIds.length === 0) {
      return { vehiculo, citas, servicios, consumos: [] };
    }

    const { data: consumoData, error: consumoError } = await supabase
      .from("consumo")
      .select("*")
      .in("id_servicio", servicioIds)
      .order("id", { ascending: true });

    const consumos = assertRows({ data: consumoData, error: consumoError });

    if (consumos.length === 0) {
      return { vehiculo, citas, servicios, consumos: [] };
    }

    const repuestoIds = consumos.map((consumo) => consumo.id_repuesto);
    const { data: repuestoData, error: repuestoError } = await supabase
      .from("repuesto_insumo")
      .select("id, nombre, marca, tamano, modelo_aplica, nro_parte, unidad_medida")
      .in("id", repuestoIds);

    const repuestos = assertRows({ data: repuestoData, error: repuestoError });
    const nombrePorId = new Map(repuestos.map((repuesto) => [repuesto.id, repuesto.nombre]));
    const marcaPorId = new Map(repuestos.map((repuesto) => [repuesto.id, repuesto.marca]));
    const tamanoPorId = new Map(repuestos.map((repuesto) => [repuesto.id, repuesto.tamano]));
    const modeloPorId = new Map(repuestos.map((repuesto) => [repuesto.id, repuesto.modelo_aplica]));
    const nroPartePorId = new Map(repuestos.map((repuesto) => [repuesto.id, repuesto.nro_parte]));
    const unidadPorId = new Map(repuestos.map((repuesto) => [repuesto.id, repuesto.unidad_medida]));

    return {
      vehiculo,
      citas,
      servicios,
      consumos: consumos.map((consumo) => ({
        ...consumo,
        repuesto_nombre: nombrePorId.get(consumo.id_repuesto) ?? "",
        repuesto_marca: marcaPorId.get(consumo.id_repuesto) ?? null,
        repuesto_tamano: tamanoPorId.get(consumo.id_repuesto) ?? null,
        repuesto_modelo_aplica: modeloPorId.get(consumo.id_repuesto) ?? null,
        repuesto_nro_parte: nroPartePorId.get(consumo.id_repuesto) ?? null,
        repuesto_unidad_medida: unidadPorId.get(consumo.id_repuesto) ?? null,
      })),
    };
  }
}