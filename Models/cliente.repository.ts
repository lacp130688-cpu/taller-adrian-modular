/**
 * Data access for `cliente`.
 *
 * Pure data access: no business rule lives here. Uniqueness of the email, the
 * "must exist" check and the Spanish error messages belong to
 * `lib/services/cliente.service.ts`.
 *
 * NOTE on relations: the hand-written `Database` type in `lib/supabase/types.ts`
 * declares `Relationships` without literal foreign-key names, which makes
 * PostgREST embeds (`select("*, vehiculo(*)")`) unresolvable for the type
 * checker. Every composed read below therefore issues two explicit queries
 * instead of one embedded one, and the relations are stitched in TypeScript.
 * If the type file is later regenerated with `supabase gen types`, these can be
 * collapsed into single embedded selects.
 */
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { ClienteInsert, ClienteRow, ClienteUpdate } from "@/lib/supabase/types";
import type { CitaMecanicaRow } from "@/lib/supabase/types";
import type { ServicioMecanicoRow } from "@/lib/supabase/types";
import type { VehiculoRow } from "@/lib/supabase/types";

import {
  assertNoError,
  assertRows,
  assertSingle,
  escapeLike,
  normalizarTerminoBusqueda,
  type Paginado,
  type RangoPaginado,
} from "./shared";
import type { ConsumoConRepuesto } from "./servicio.repository";

/** Cliente plus its vehicles. Result of {@link ClienteRepository.obtenerConVehiculos}. */
export interface ClienteConVehiculos {
  cliente: ClienteRow;
  vehiculos: VehiculoRow[];
}

/** Full workshop history of a customer. Result of {@link ClienteRepository.obtenerConHistorial}. */
export interface ClienteConHistorial {
  cliente: ClienteRow;
  vehiculos: VehiculoRow[];
  /** Appointments of every vehicle owned by the customer. */
  citas: CitaMecanicaRow[];
  /** Service orders of every vehicle owned by the customer. */
  servicios: ServicioMecanicoRow[];
  /** Materials consumed by those service orders (with the part details). */
  consumos: ConsumoConRepuesto[];
}

export class ClienteRepository {
  /**
   * Page of customers, newest last.
   *
   * `rango` is optional so a caller can ask for "everything" by passing
   * `{ from: null, to: null }` (what `parsePagination` returns for `limit=0`).
   *
   * `buscar` filters by name OR phone (case-insensitive substring). It is a
   * server-side filter on purpose: the admin list is paginated, so filtering in
   * the browser would only ever search the page already loaded and silently
   * fail to find a customer on another page.
   *
   * The pattern is escaped with `escapeLike` before it reaches PostgREST, so a
   * value containing `%` or `_` matches those characters literally instead of
   * acting as a wildcard. PostgREST renders `.or()` as `or=(...)`, where a comma
   * separates conditions, so a comma inside the term is escaped too - otherwise
   * "Perez, Juan" would be parsed as two conditions.
   */
  async listar(rango?: RangoPaginado, buscar?: string): Promise<Paginado<ClienteRow>> {
    const supabase = getSupabaseAdmin();

    let query = supabase.from("cliente").select("*", { count: "exact" }).order("id", {
      ascending: true,
    });

    const termino = normalizarTerminoBusqueda(buscar);

    if (termino !== null) {
      const patron = escapeLike(termino).replace(/,/g, "\\,");
      query = query.or(`nombre.ilike.%${patron}%,nombres.ilike.%${patron}%,apellidos.ilike.%${patron}%,telefono.ilike.%${patron}%`);
    }

    if (rango !== undefined && rango.from !== null && rango.to !== null) {
      query = query.range(rango.from, rango.to);
    }

    const { data, count, error } = await query;

    return { data: assertRows({ data, error }), total: count ?? 0 };
  }

  /** Single customer by id, or `null` when it does not exist. */
  async obtenerPorId(id: number): Promise<ClienteRow | null> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase.from("cliente").select("*").eq("id", id).maybeSingle();

    return assertNoError({ data, error });
  }

  /**
   * Case-insensitive email lookup used to detect a duplicate.
   *
   * `ilike` is case-insensitive in Postgres; the wildcards inside the pattern
   * are escaped first so an address containing `%` cannot match other rows.
   */
  async obtenerPorEmail(email: string): Promise<ClienteRow | null> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("cliente")
      .select("*")
      .ilike("email", escapeLike(email))
      .maybeSingle();

    return assertNoError({ data, error });
  }

  /**
   * Customers whose e-mail shares the given LOCAL part, whatever the domain.
   *
   * `luchex130688@gmail.com` and `luchex130688@hotmail.com` are the SAME
   * person signing up twice: the local part is what the user chooses, the
   * domain is what their mail provider happens to own. The pattern is
   * `<local>@%`, so every domain matches at once.
   *
   * The local part is escaped with `escapeLike` before it reaches PostgREST:
   * a `%` or a `_` inside it must match those characters literally, or the
   * search would match rows that have nothing to do with this address.
   *
   * `ilike` (not `like`) because e-mail is case-insensitive in practice: a
   * row stored as `Luchex130688@gmail.com` must be found by the lower-cased
   * local part the caller passes in. The pattern ends in `@%`, so every
   * domain matches at once.
   */
  async buscarPorLocalParteEmail(localParte: string): Promise<ClienteRow[]> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("cliente")
      .select("*")
      .ilike("email", `${escapeLike(localParte)}@%`);

    return assertRows({ data, error });
  }

  /**
   * Customers with exactly this phone number.
   *
   * The phone is the other STRONG duplicate signal: two rows with the same
   * number are the same person (or the same household), whatever the name or
   * the e-mail say.
   */
  async buscarPorTelefono(telefono: string): Promise<ClienteRow[]> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase.from("cliente").select("*").eq("telefono", telefono);

    return assertRows({ data, error });
  }

  /**
   * Customers whose name contains any of the given tokens.
   *
   * The filter is built as ONE `or=(...)` expression with every variant of
   * every token. It has to be a single call: postgrest-js writes the `or`
   * parameter into the query string, and a second call would replace the
   * first one instead of adding to it, silently narrowing the search.
   *
   * Each token arrives exactly as the user wrote it (lower-cased, accents
   * kept) and contributes two patterns: the token itself and, when it is
   * different, its unaccented form. That is what lets a name stored as
   * `Jose Perez` be found by the token `josé` and a name stored as
   * `José Pérez` be found by the token `jose`. Postgres has no `unaccent`
   * here, so the accent has to be worked around on both sides of the search.
   *
   * The values escape the `LIKE` wildcards (`%`, `_`) and the comma, because
   * PostgREST renders `.or()` as `or=(...)` where a comma separates
   * conditions - the same convention `listar` uses.
   */
  async buscarPorTokensNombre(tokens: string[]): Promise<ClienteRow[]> {
    if (tokens.length === 0) {
      return [];
    }

    const supabase = getSupabaseAdmin();

    const condiciones: string[] = [];

    tokens.forEach((token) => {
      const base = token.trim();

      if (base.length === 0) {
        return;
      }

      const variantes = [base];
      const sinAcentos = base.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

      if (sinAcentos !== base) {
        variantes.push(sinAcentos);
      }

      variantes.forEach((variante) => {
        const patron = escapeLike(variante).replace(/,/g, "\\,");

        condiciones.push(`nombre.ilike.%${patron}%`);
        condiciones.push(`nombres.ilike.%${patron}%`);
        condiciones.push(`apellidos.ilike.%${patron}%`);
      });
    });

    if (condiciones.length === 0) {
      return [];
    }

    const { data, error } = await supabase.from("cliente").select("*").or(condiciones.join(","));

    return assertRows({ data, error });
  }

  /**
   * Customer linked to a Supabase Auth account, looked up by `cliente.auth_uid`.
   *
   * This is the join that turns a JWT into "which customer row is this?" for
   * every self-service endpoint (`/api/clientes/me`). A `null` return is a
   * legitimate answer, not an error: it means the account has no customer row
   * yet (old account, or an ADMIN), and deciding what to do about that is the
   * caller's job - see `lib/auth/own.ts`.
   *
   * `.maybeSingle()` rather than `.single()`: zero matches is the common case
   * for accounts without a linked row, and it must not surface as a PGRST116.
   */
  async obtenerPorAuthUid(authUid: string): Promise<(ClienteRow & { auth_uid: string | null }) | null> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("cliente")
      .select("*")
      .eq("auth_uid", authUid)
      .maybeSingle();

    return assertNoError({ data, error });
  }

  /**
   * Links (or re-links) an existing customer row to a Supabase Auth user.
   *
   * Only ever called from server code that already verified ownership; the
   * zod schemas never expose `auth_uid`, so a client cannot point its session
   * at somebody else's row.
   *
   * No-op when the id does not exist: a silent `0 rows` update is not an error,
   * and callers that need a 404 must check existence first.
   */
  async actualizarAuthUid(id: number, authUid: string): Promise<void> {
    const supabase = getSupabaseAdmin();

    const { error } = await supabase.from("cliente").update({ auth_uid: authUid }).eq("id", id);

    assertNoError({ data: null, error });
  }

  /**
   * Persists a customer and returns the stored row.
   *
   * No `.single()` on an empty insert: a successful INSERT always returns the
   * inserted row, and `assertNoError` turns any real failure into a thrown
   * `PostgrestError` for `handleApiError` to map.
   */
  async crear(data: ClienteInsert): Promise<ClienteRow> {
    const supabase = getSupabaseAdmin();

    const { data: row, error } = await supabase.from("cliente").insert(data).select("*").single();

    return assertSingle({ data: row, error });
  }

  /** Updates a customer. Returns `null` when the id does not exist. */
  async actualizar(id: number, data: ClienteUpdate): Promise<ClienteRow | null> {
    const supabase = getSupabaseAdmin();

    const { data: row, error } = await supabase
      .from("cliente")
      .update(data)
      .eq("id", id)
      .select("*")
      .maybeSingle();

    return assertNoError({ data: row, error });
  }

  /**
   * Hard delete.
   *
   * Returns `false` when no row matched, so the service can answer 404 instead
   * of a silent 204. A `23503` (still referenced by a vehicle) is rethrown and
   * mapped to 409 by `handleApiError`; see `ClienteService.eliminar` for the
   * deletion strategy.
   */
  async eliminar(id: number): Promise<boolean> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase.from("cliente").delete().eq("id", id).select("id");

    return assertRows({ data, error }).length > 0;
  }

  /** Total number of customers. */
  async contar(): Promise<number> {
    const supabase = getSupabaseAdmin();

    const { count, error } = await supabase.from("cliente").select("*", { count: "exact", head: true });

    return assertNoError({ data: count, error }) ?? 0;
  }

  /** Customer with the vehicles they own, or `null` when the customer is missing. */
  async obtenerConVehiculos(id: number): Promise<ClienteConVehiculos | null> {
    const supabase = getSupabaseAdmin();

    const cliente = await this.obtenerPorId(id);

    if (cliente === null) {
      return null;
    }

    const { data, error } = await supabase
      .from("vehiculo")
      .select("*")
      .eq("id_cliente", id)
      .order("id", { ascending: true });

    return { cliente, vehiculos: assertRows({ data, error }) };
  }

  /**
   * Everything the customer ever did at the workshop.
   *
   * The appointments and service orders hang off the customer's vehicles, so the
   * vehicle ids are resolved first and then used as the `in` filter of both
   * child queries. A customer with no vehicles yields empty arrays rather than a
   * query with an empty `in` list, which PostgREST treats as `IN ()` (invalid).
   */
  async obtenerConHistorial(id: number): Promise<ClienteConHistorial | null> {
    const supabase = getSupabaseAdmin();

    const cliente = await this.obtenerPorId(id);

    if (cliente === null) {
      return null;
    }

    const { data: vehiculoData, error: vehiculoError } = await supabase
      .from("vehiculo")
      .select("*")
      .eq("id_cliente", id)
      .order("id", { ascending: true });

    const vehiculos = assertRows({ data: vehiculoData, error: vehiculoError });
    const vehiculoIds = vehiculos.map((vehiculo) => vehiculo.id);

    if (vehiculoIds.length === 0) {
      return { cliente, vehiculos, citas: [], servicios: [], consumos: [] };
    }

    const [citasResult, serviciosResult] = await Promise.all([
      supabase
        .from("cita_mecanica")
        .select("*")
        .in("id_vehiculo", vehiculoIds)
        .order("fecha", { ascending: false }),
      supabase
        .from("servicio_mecanico")
        .select("*")
        .in("id_vehiculo", vehiculoIds)
        .order("fecha", { ascending: false }),
    ]);

    const citas = assertRows({ data: citasResult.data, error: citasResult.error });
    const servicios = assertRows({ data: serviciosResult.data, error: serviciosResult.error });
    const servicioIds = servicios.map((servicio) => servicio.id);

    if (servicioIds.length === 0) {
      return { cliente, vehiculos, citas, servicios, consumos: [] };
    }

    const { data: consumoData, error: consumoError } = await supabase
      .from("consumo")
      .select("*")
      .in("id_servicio", servicioIds)
      .order("id", { ascending: true });

    const consumos = assertRows({ data: consumoData, error: consumoError });

    if (consumos.length === 0) {
      return { cliente, vehiculos, citas, servicios, consumos: [] };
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
      cliente,
      vehiculos,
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
