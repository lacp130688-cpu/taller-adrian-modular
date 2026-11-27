/**
 * Business rules for `cliente`.
 *
 * This is the layer that owns the Spanish end-user messages, the 404/409
 * decisions and the cross-repository coordination. Repositories only move rows.
 */
import { ListarClientes } from "@/cliente/application/use-cases/listar-clientes";
import type { ClienteInsert, ClienteRango, ClienteUpdate } from "@/cliente/domain/entities/cliente";
import type { ClientePort } from "@/cliente/domain/ports/cliente";
import { SupabaseClienteRepository } from "@/cliente/infrastructure/repositories/supabase-cliente.repository";
import { ApiError } from "@/infrastructure/core/errors/api-error";
import type { ClienteConHistorial } from "@/infrastructure/persistence";
import type { Paginado } from "@/infrastructure/persistence";
import type { ClienteRow } from "@/infrastructure/core/supabase/types";
import {
  ClienteCreateSchema,
  ClienteUpdateSchema,
  type ClienteCreateInput,
  type ClienteUpdateInput,
} from "@/infrastructure/helpers/validations";
import {
  extraerLocalParte,
  senalesDuplicado,
  tokensNombre,
  type CandidatoDuplicado,
} from "@/infrastructure/helpers/validations/duplicados";
import { nombreCompletoPersona } from "@/infrastructure/helpers/validations/reglas";
import type { PaginationParams } from "@/infrastructure/helpers/utils/pagination";

/**
 * Wire shape for a customer. `nombre` is a DISPLAY string computed here from the
 * atomic fields so existing clients keep their contract without ever reading the
 * legacy `cliente.nombre` column.
 */
export type ClienteDTO = ClienteRow & { nombre: string };

/** Computes the display name at the response boundary. */
export function aClienteDTO(fila: ClienteRow): ClienteDTO {
  return {
    ...fila,
    nombre: nombreCompletoPersona(fila.nombres ?? "", fila.apellidos ?? ""),
  };
}

/** Full history whose customer entry also carries the computed display name. */
export type ClienteConHistorialDTO = Omit<ClienteConHistorial, "cliente"> & {
  cliente: ClienteDTO;
};

/** Port shape shared by the service, its adapter and contract doubles. */
export type ClientePuerto = ClientePort<Omit<ClienteConHistorial, "cliente">>;

export class ClienteService {
  private readonly clientes: ClientePuerto;
  private readonly listarClientes: ListarClientes;

  constructor(repositorio: ClientePuerto = new SupabaseClienteRepository()) {
    this.clientes = repositorio;
    this.listarClientes = new ListarClientes(repositorio);
  }

  /**
   * Page of customers, optionally filtered by a free-text search term.
   *
   * `parsePagination` hands back `from`/`to` as `null` when the client asks for
   * `limit=0`, which the repository reads as "return everything".
   *
   * `buscar` matches name OR phone. It is forwarded untouched (only trimmed and
   * capped by the repository) because deciding HOW to match is data access, not
   * a business rule: the inferred business rule is just "the admin can search
   * by the two fields they know", and the columns are named in the repository.
   */
  async listar(paginacion: PaginationParams, buscar?: string): Promise<Paginado<ClienteDTO>> {
    const pagina = await this.listarClientes.execute(
      { from: paginacion.from, to: paginacion.to },
      buscar
    );
    return { ...pagina, data: pagina.data.map(aClienteDTO) };
  }

  /**
   * One customer by id.
   *
   * @throws {ApiError} 404 when the customer does not exist.
   */
  async obtener(id: number): Promise<ClienteDTO> {
    const cliente = await this.clientes.obtenerPorId(id);

    if (cliente === null) {
      throw ApiError.notFound("Cliente no encontrado", [
        `No existe un cliente con el id ${id}.`,
      ]);
    }

    return aClienteDTO(cliente);
  }

  /**
   * Customers that could be the same person as the data being registered.
   *
   * Three independent lookups are merged by id: the ones sharing the e-mail
   * LOCAL part (whatever the domain), the ones sharing the phone, and the
   * ones whose name contains any token of the new name. A row found by one
   * lookup is still checked against the other two signals, so a candidate
   * found by e-mail also reports `nombre_similar` when its name matches.
   *
   * The name lookup only runs with TWO OR MORE tokens: a single word cannot
   * be similar to anything meaningful, and the name rule already rejects it.
   *
   * @returns the candidates that match at least one signal, sorted by id.
   */
  async detectarPosiblesDuplicados(entrada: {
    nombre?: string;
    nombres?: string | null;
    apellidos?: string | null;
    telefono: string | null;
    email: string | null;
  }): Promise<CandidatoDuplicado[]> {
    const nombre = (entrada.nombre || [entrada.nombres, entrada.apellidos].filter(Boolean).join(" ")).trim();
    const localParte = entrada.email === null ? null : extraerLocalParte(entrada.email);
    const tokens = tokensNombre(nombre);

    const porLocalParte: Promise<ClienteRow[]> =
      localParte === null
        ? Promise.resolve([])
        : this.clientes.buscarPorLocalParteEmail(localParte);
    const porTelefono: Promise<ClienteRow[]> =
      entrada.telefono === null
        ? Promise.resolve([])
        : this.clientes.buscarPorTelefono(entrada.telefono);
    const porNombre: Promise<ClienteRow[]> =
      tokens.length >= 2
        ? this.clientes.buscarPorTokensNombre(tokens)
        : Promise.resolve([]);

    const [locales, telefonos, nombres] = await Promise.all([
      porLocalParte,
      porTelefono,
      porNombre,
    ]);

    const porId = new Map<number, ClienteRow>();

    locales.concat(telefonos, nombres).forEach((fila) => {
      porId.set(fila.id, fila);
    });

    const candidatos: CandidatoDuplicado[] = [];

    porId.forEach((fila) => {
      const nombreFila = nombreCompletoPersona(fila.nombres ?? "", fila.apellidos ?? "");
      const senales = senalesDuplicado(
        { nombre: nombreFila, email: fila.email, telefono: fila.telefono },
        { nombre, email: entrada.email, telefono: entrada.telefono }
      );

      if (senales.length === 0) {
        return;
      }

      candidatos.push({
        id: fila.id,
        nombre: nombreFila,
        email: fila.email,
        telefono: fila.telefono,
        senales,
      });
    });

    return candidatos.sort((a, b) => a.id - b.id);
  }

  /**
   * Creates a customer.
   *
   * Duplicate email: the assumed schema has NO unique index on `cliente.email`,
   * so Postgres will never raise `23505` for it. The check is therefore done here
   * as a pre-flight lookup and the failure is reported as a 409 with a message
   * that tells the user which field collided. This is a read-then-write check and
   * is therefore racy under concurrency: two simultaneous requests can both pass
   * it. Closing that hole properly needs a database constraint, which is out of
   * scope here (the schema is fixed). Recommended follow-up: add
   * `create unique index cliente_email_uniq on cliente (lower(email)) where email is not null`
   * and keep this pre-flight check only for a nicer error message.
   *
   * POSSIBLE DUPLICATES: an EXACT duplicate e-mail is the error above, but a
   * customer can also show up twice with a different domain on the same local
   * part, with the same phone, or with a very similar name. The check is a
   * WARNING, not a block: the administrator sees the candidates and decides,
   * forcing the creation with `forzar: true` when they are two different
   * people. `forzar` skips the check entirely; it never skips the schema
   * validation nor the exact-duplicate e-mail check.
   *
   * @throws {ApiError} 400 on schema violation, 409 on duplicate email, 409
   *   with the candidate list on a possible duplicate.
   */
  async crear(input: unknown, opciones?: { forzar?: boolean }): Promise<ClienteDTO> {
    const data = ClienteCreateSchema.parse(input) as ClienteCreateInput & {
      nombres?: string | null;
      apellidos?: string | null;
    };

    await this.asegurarEmailUnico(data.email ?? null, undefined);

    if (opciones?.forzar !== true) {
      const duplicados = await this.detectarPosiblesDuplicados({
        nombre: data.nombre,
        nombres: data.nombres ?? null,
        apellidos: data.apellidos ?? null,
        telefono: data.telefono ?? null,
        email: data.email ?? null,
      });

      if (duplicados.length > 0) {
        throw ApiError.posibleDuplicado(
          "Posible cliente duplicado",
          [
            "Ya existe un cliente con datos similares. Revise la lista de posibles duplicados y cree el cliente con 'forzar' si se trata de una persona distinta.",
          ],
          { posibles_duplicados: duplicados }
        );
      }
    }

    const datos: ClienteInsert = {
      nombres: data.nombres ?? null,
      apellidos: data.apellidos ?? null,
      telefono: data.telefono ?? null,
      email: data.email ?? null,
      direccion: data.direccion ?? null,
      rango: data.rango ?? null,
    };
    const creado = await this.clientes.crear(datos);

    return aClienteDTO(creado);
  }

  /**
   * Updates a customer.
   *
   * @throws {ApiError} 400 on schema violation, 404 when missing, 409 when the
   *   email would collide with another customer.
   */
  async actualizar(id: number, input: unknown): Promise<ClienteDTO> {
    const data = ClienteUpdateSchema.parse(input) as ClienteUpdateInput & {
      nombres?: string | null;
      apellidos?: string | null;
      telefono?: string | null;
      email?: string | null;
      direccion?: string | null;
      rango?: ClienteRango | null;
    };

    await this.obtener(id);

    // Only re-check when the email is actually part of this update: a partial
    // update that leaves the email alone cannot create a duplicate.
    if (data.email !== undefined) {
      await this.asegurarEmailUnico((data.email as string | null) ?? null, id);
    }

    const patch: ClienteUpdate = {};
    if (data.nombres !== undefined) patch.nombres = data.nombres;
    if (data.apellidos !== undefined) patch.apellidos = data.apellidos;
    if (data.telefono !== undefined) patch.telefono = data.telefono;
    if (data.email !== undefined) patch.email = data.email;
    if (data.direccion !== undefined) patch.direccion = data.direccion;
    if (data.rango !== undefined) patch.rango = data.rango;
    const actualizado = await this.clientes.actualizar(id, patch);

    if (actualizado === null) {
      // The row existed a moment ago, so a null here means it was deleted
      // concurrently; reporting 404 is the honest answer.
      throw ApiError.notFound("Cliente no encontrado", [
        `No existe un cliente con el id ${id}.`,
      ]);
    }

    return aClienteDTO(actualizado);
  }

  /**
   * Deletes a customer. HARD delete, no soft-delete column.
   *
   * DELETION STRATEGY (spec rule 23: "los registros eliminados no deben romper
   * las relaciones históricas"):
   *   The assumed schema has no `activo` / `eliminado_en` column, and the schema
   *   is fixed for this project, so a logical delete is not available without
   *   inventing a column. The chosen strategy is therefore a PHYSICAL delete
   *   protected by the foreign keys: `vehiculo.id_cliente` references this table,
   *   so a customer who still owns a vehicle cannot be removed at all - the
   *   database rejects the DELETE with `23503` and `handleApiError` maps it to a
   *   409. History is never broken, because the parent row cannot disappear while
   *   children point at it.
   *
   *   What that means for the caller: "delete a customer" only succeeds for a
   *   customer with no vehicles, which is the correct outcome for this schema.
   *   If a real workshop needs to "retire" a customer while keeping their
   *   vehicle history, the follow-up ticket is to add
   *   `eliminado_en timestamptz` to `cliente` and filter every read on
   *   `eliminado_en is null`. That is a schema change and deliberately out of
   *   scope here.
   *
   * @throws {ApiError} 404 when the customer does not exist.
   */
  async eliminar(id: number): Promise<void> {
    await this.obtener(id);

    const eliminado = await this.clientes.eliminar(id);

    if (!eliminado) {
      throw ApiError.notFound("Cliente no encontrado", [
        `No existe un cliente con el id ${id}.`,
      ]);
    }
  }

  /**
   * Full history: the customer, their vehicles, and the appointments and service
   * orders of those vehicles.
   *
   * @throws {ApiError} 404 when the customer does not exist.
   */
  async historial(id: number): Promise<ClienteConHistorialDTO> {
    const historial = await this.clientes.obtenerConHistorial(id);

    if (historial === null) {
      throw ApiError.notFound("Cliente no encontrado", [
        `No existe un cliente con el id ${id}.`,
      ]);
    }

    return { ...historial, cliente: aClienteDTO(historial.cliente) };
  }

  /**
   * Rejects an email that is already taken by a different customer.
   *
   * `null`/`undefined` means "no email to check" and is always allowed: the
   * column is nullable and several customers may have no contact address.
   */
  private async asegurarEmailUnico(email: string | null | undefined, idExcluido: number | undefined) {
    if (email === null || email === undefined) {
      return;
    }

    const existente = await this.clientes.obtenerPorEmail(email);

    if (existente !== null && existente.id !== idExcluido) {
      throw ApiError.conflict("El correo electrónico ya está registrado", [
        `Ya existe un cliente con el correo ${email}.`,
      ]);
    }
  }
}
