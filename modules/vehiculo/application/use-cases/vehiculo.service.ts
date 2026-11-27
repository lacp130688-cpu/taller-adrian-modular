/**
 * Business rules for `vehiculo`.
 *
 * Owns the two referential rules of the spec for this table: the vehicle must
 * belong to an existing customer, and the plate must be unique.
 */
import { BuscarVehiculos } from "@/vehiculo/application/use-cases/buscar-vehiculos";
import type { AlmacenamientoFotosPort, VehiculoRepositoryPort } from "@/vehiculo/domain/ports/vehiculo";
import { SupabaseAlmacenamientoFotos } from "@/vehiculo/infrastructure/repositories/supabase-vehiculo-fotos.adapter";
import { SupabaseVehiculoRepository } from "@/vehiculo/infrastructure/repositories/supabase-vehiculo.adapter";
import { ApiError } from "@/infrastructure/core/errors/api-error";
import { ClienteRepository, pathFromPublicUrl } from "@/infrastructure/persistence";
import type { Paginado, VehiculoConHistorial } from "@/infrastructure/persistence";
import type { VehiculoRow } from "@/infrastructure/core/supabase/types";
import type { PaginationParams } from "@/infrastructure/helpers/utils/pagination";
import {
  VehiculoCreateSchema,
  VehiculoUpdateSchema,
  type VehiculoCreateInput,
  type VehiculoUpdateInput,
} from "@/infrastructure/helpers/validations";

/** Port shape shared by the service, its adapter and contract doubles. */
export type VehiculoPuerto = VehiculoRepositoryPort<Omit<VehiculoConHistorial, "vehiculo">>;

export class VehiculoService {
  private readonly vehiculos: VehiculoPuerto;
  private readonly clientes: ClienteRepository;
  private readonly storage: AlmacenamientoFotosPort;
  private readonly buscarVehiculos: BuscarVehiculos;

  constructor(
    vehiculos: VehiculoPuerto = new SupabaseVehiculoRepository(),
    clientes: ClienteRepository = new ClienteRepository(),
    storage: AlmacenamientoFotosPort = new SupabaseAlmacenamientoFotos()
  ) {
    this.vehiculos = vehiculos;
    this.clientes = clientes;
    this.storage = storage;
    this.buscarVehiculos = new BuscarVehiculos(vehiculos);
  }

  /**
   * Page of vehicles, optionally searched by plate or owner name.
   *
   * The term is forwarded untouched: how to match it is data access, not a
   * business rule. The repository trims, caps and escapes it before it reaches
   * PostgREST.
   */
  async listar(paginacion: PaginationParams, buscar?: string): Promise<Paginado<VehiculoRow>> {
    return this.buscarVehiculos.execute({ from: paginacion.from, to: paginacion.to }, buscar);
  }

  /**
   * One vehicle by id.
   *
   * @throws {ApiError} 404 when the vehicle does not exist.
   */
  async obtener(id: number): Promise<VehiculoRow> {
    const vehiculo = await this.vehiculos.obtenerPorId(id);

    if (vehiculo === null) {
      throw ApiError.notFound("Vehículo no encontrado", [
        `No existe un vehículo con el id ${id}.`,
      ]);
    }

    return vehiculo;
  }

  /**
   * Creates a vehicle.
   *
   * Rules enforced here:
   *   1. `id_cliente` must point at an existing customer.
   *   2. `placa` must be unique (case-insensitive, like every real plate).
   *   3. The model year is stored in the column `anio`. The schema also carries a
   *      UNIQUE index on `placa` (`vehiculo_placa_unica_uidx`, see
   *      `supabase/migrations/0009_vehiculo_placa_unica.sql`), so a racing pair of
   *      requests still fails with `23505` -> 409 through `handleApiError`; the
   *      pre-flight check below exists to produce a message that names the field.
   *
   *      That index is CASE-INSENSITIVE and whitespace-hardened
   *      (`upper(btrim(translate(placa, ...)))`) so it matches the `ilike` lookup
   *      below. A plain `UNIQUE (placa)` would let "abc123" slip past "ABC123"
   *      through the very race the index exists to stop.
   *
   * @throws {ApiError} 400 on schema violation, 404 for an unknown customer,
   *   409 for a duplicate plate.
   */
  async crear(input: unknown): Promise<VehiculoRow> {
    const data: VehiculoCreateInput = VehiculoCreateSchema.parse(input);

    await this.asegurarClienteExiste(data.id_cliente);
    await this.asegurarPlacaUnica(data.placa, undefined);

    return this.vehiculos.crear({
      id_cliente: data.id_cliente,
      placa: data.placa,
      marca: data.marca ?? null,
      modelo: data.modelo ?? null,
      anio: data.anio ?? null,
      color: data.color ?? null,
    });
  }

  /**
   * Updates a vehicle.
   *
   * The `anio` column is only written when the payload actually carries a year,
   * so a partial update that omits it leaves the stored value untouched.
   *
   * @throws {ApiError} 400 on schema violation, 404 when the vehicle (or the
   *   target customer) is missing, 409 for a duplicate plate.
   */
  async actualizar(id: number, input: unknown): Promise<VehiculoRow> {
    const data: VehiculoUpdateInput = VehiculoUpdateSchema.parse(input);

    await this.obtener(id);

    if (data.id_cliente !== undefined) {
      await this.asegurarClienteExiste(data.id_cliente);
    }

    if (data.placa !== undefined) {
      await this.asegurarPlacaUnica(data.placa, id);
    }

    const actualizado = await this.vehiculos.actualizar(id, {
      ...(data.id_cliente !== undefined ? { id_cliente: data.id_cliente } : {}),
      ...(data.placa !== undefined ? { placa: data.placa } : {}),
      ...(data.marca !== undefined ? { marca: data.marca } : {}),
      ...(data.modelo !== undefined ? { modelo: data.modelo } : {}),
      ...(data.anio !== undefined ? { anio: data.anio } : {}),
      ...(data.color !== undefined ? { color: data.color } : {}),
    });

    if (actualizado === null) {
      throw ApiError.notFound("Vehículo no encontrado", [
        `No existe un vehículo con el id ${id}.`,
      ]);
    }

    return actualizado;
  }

  /**
   * Deletes a vehicle. HARD delete, protected by the foreign keys.
   *
   * Same strategy as `ClienteService.eliminar` and for the same reason (rule 23):
   * the schema has no soft-delete column, and `cita_mecanica.id_vehiculo` /
   * `servicio_mecanico.id_vehiculo` reference this row, so a vehicle that still
   * has history cannot be deleted - the database raises `23503` and
   * `handleApiError` answers 409. A delete therefore only ever removes a
   * vehicle with no appointments and no service orders, which is precisely the
   * case where there is no history to protect.
   *
   * @throws {ApiError} 404 when the vehicle does not exist.
   */
  async eliminar(id: number): Promise<void> {
    await this.obtener(id);

    const eliminado = await this.vehiculos.eliminar(id);

    if (!eliminado) {
      throw ApiError.notFound("Vehículo no encontrado", [
        `No existe un vehículo con el id ${id}.`,
      ]);
    }
  }

  /** Vehicles owned by a customer. 404 when the customer does not exist. */
  async listarPorCliente(idCliente: number): Promise<VehiculoRow[]> {
    const cliente = await this.clientes.obtenerPorId(idCliente);

    if (cliente === null) {
      throw ApiError.notFound("Cliente no encontrado", [
        `No existe un cliente con el id ${idCliente}.`,
      ]);
    }

    return this.vehiculos.obtenerPorCliente(idCliente);
  }

  // -------------------------------------------------------------------------
  // Self-service ("mi-*") operations for the CLIENTE role.
  //
  // Every method below takes the `idCliente` resolved from the JWT by
  // `requireClienteActual` and never from the path or the body, which is what
  // makes ownership a structural property of the call instead of a check a
  // route could forget to run. A vehicle that exists but belongs to somebody
  // else is answered exactly like one that does not exist (404 "Vehículo no
  // encontrado"), so these endpoints cannot be used as an existence oracle for
  // another customer's fleet.
  // -------------------------------------------------------------------------

  /**
   * Page of the caller's own vehicles - `GET /api/mis-vehiculos`.
   *
   * Paginated for symmetry with every other list endpoint even though a single
   * customer owns a handful of vehicles; `limit=0` still returns them all.
   */
  async listarDeCliente(idCliente: number, paginacion: PaginationParams): Promise<Paginado<VehiculoRow>> {
    return this.buscarVehiculos.porCliente(idCliente, {
      from: paginacion.from,
      to: paginacion.to,
    });
  }

  /**
   * Registers a vehicle FOR the caller - `POST /api/mis-vehiculos`.
   *
   * `id_cliente` is injected AFTER spreading the raw body, so any value the
   * client sent is overwritten rather than trusted: a customer can only ever
   * create a vehicle under their own row. The schema still validates the rest
   * of the payload (`.strict()` rejects `foto_url`, which has its own route).
   *
   * The customer row is known to exist (`requireClienteActual`), so the only
   * rule left to enforce here is plate uniqueness, which `crear` already owns.
   *
   * @throws {ApiError} 400 on schema violation, 409 for a duplicate plate.
   */
  async crearParaCliente(idCliente: number, input: unknown): Promise<VehiculoRow> {
    const body = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;

    return this.crear({ ...body, id_cliente: idCliente });
  }

  /**
   * One of the caller's own vehicles.
   *
   * @throws {ApiError} 404 when the vehicle does not exist OR belongs to a
   *   different customer - one message for both cases, on purpose.
   */
  async obtenerDeCliente(idCliente: number, id: number): Promise<VehiculoRow> {
    const vehiculo = await this.vehiculos.obtenerPorId(id);

    if (vehiculo === null || vehiculo.id_cliente !== idCliente) {
      throw ApiError.notFound("Vehículo no encontrado", [
        `No existe un vehículo con el id ${id}.`,
      ]);
    }

    return vehiculo;
  }

  /**
   * Updates the caller's own vehicle - `PATCH /api/mis-vehiculos/[id]`.
   *
   * ONLY `placa`, `marca`, `modelo`, `anio` and `color` travel to the
   * repository. `id_cliente` is rejected with a 400 instead of being silently
   * dropped, because a caller who tried to reassign the vehicle deserves to be
   * told the field is not theirs to write; `foto_url` never reaches this method
   * at all (it is not in `VehiculoCreateSchema`, so `.strict()` rejects it with
   * "Campo no permitido" and the photo keeps flowing through
   * `POST /api/vehiculos/[id]/foto`).
   *
   * @throws {ApiError} 400 on schema violation or on `id_cliente` in the body,
   *   404 when the vehicle is not the caller's, 409 for a duplicate plate.
   */
  async actualizarDeCliente(idCliente: number, id: number, input: unknown): Promise<VehiculoRow> {
    const data: VehiculoUpdateInput = VehiculoUpdateSchema.parse(input);

    if (data.id_cliente !== undefined) {
      throw ApiError.badRequest("No puedes cambiar el propietario del vehículo", [
        "El vehículo pertenece a tu cuenta; esta propiedad no se modifica desde aquí.",
      ]);
    }

    await this.obtenerDeCliente(idCliente, id);

    return this.actualizar(id, {
      ...(data.placa !== undefined ? { placa: data.placa } : {}),
      ...(data.marca !== undefined ? { marca: data.marca } : {}),
      ...(data.anio !== undefined ? { anio: data.anio } : {}),
      ...(data.color !== undefined ? { color: data.color } : {}),
      ...(data.modelo !== undefined ? { modelo: data.modelo } : {}),
    });
  }

  /**
   * Deletes the caller's own vehicle - `DELETE /api/mis-vehiculos/[id]`.
   *
   * Same strategy as {@link eliminar}: a hard delete guarded by the foreign
   * keys, so a vehicle that still has appointments or service orders answers
   * 409 instead of orphaning history.
   *
   * @throws {ApiError} 404 when the vehicle is not the caller's, 409 when it is
   *   still referenced.
   */
  async eliminarDeCliente(idCliente: number, id: number): Promise<void> {
    await this.obtenerDeCliente(idCliente, id);

    await this.eliminar(id);
  }

  /**
   * Full history of a vehicle: the vehicle, its appointments, its service orders
   * and the materials those orders consumed.
   *
   * @throws {ApiError} 404 when the vehicle does not exist.
   */
  async historial(id: number): Promise<VehiculoConHistorial> {
    const historial = await this.vehiculos.obtenerConHistorial(id);

    if (historial === null) {
      throw ApiError.notFound("Vehículo no encontrado", [
        `No existe un vehículo con el id ${id}.`,
      ]);
    }

    return historial;
  }

  /**
   * Sube una foto al storage y actualiza `foto_url` del vehículo.
   * 
   * NOTA: Este método SOLO sube al storage y actualiza la URL en BD. La validación
   * de identidad (dueño del vehículo vs ADMIN) debe realizarse en la ruta (usando
   * `requireClienteActual`/`getClienteAutenticado` + verificación de propiedad).
   * 
   * Si ya existe una foto anterior, intenta eliminarla del storage parseando el path
   * desde `foto_url`. Si no es posible parsearlo (URL no reconocida), se deja huérfana
   * (trade-off documentado: solo se guarda `foto_url` en BD).
   */
  async subirFoto(idVehiculo: number, buffer: Buffer, contentType: string): Promise<{ foto_url: string; photo_path?: string }> {
    const vehiculo = await this.obtener(idVehiculo);

    // Eliminar foto anterior si existe
    if (vehiculo.foto_url) {
      const oldPath = pathFromPublicUrl(vehiculo.foto_url);
      if (oldPath) {
        // Limpieza best-effort (no bloquea subida nueva)
        this.storage.eliminarFoto(oldPath).catch(() => {
          // Ignorado intencionalmente
        });
      }
      // Si no se puede parsear el path, queda huérfana (limitación documentada)
    }

    const subida = await this.storage.subirFotoVehiculo(idVehiculo, buffer, contentType);
    await this.vehiculos.actualizar(idVehiculo, { foto_url: subida.url });

    return { foto_url: subida.url, photo_path: subida.path };
  }

  /**
   * Actualiza directamente `foto_url` del vehículo.
   * Útil para completar perfiles si se desea setear una URL pública existente.
   */
  async actualizarFotoUrl(idVehiculo: number, fotoUrl: string): Promise<void> {
    await this.obtener(idVehiculo);
    await this.vehiculos.actualizar(idVehiculo, { foto_url: fotoUrl });
  }

  /**
   * Elimina la foto del vehículo (limpia URL en BD y archivo en storage si es posible).
   */
  async eliminarFoto(idVehiculo: number): Promise<void> {
    const vehiculo = await this.obtener(idVehiculo);

    if (vehiculo.foto_url) {
      const oldPath = pathFromPublicUrl(vehiculo.foto_url);
      if (oldPath) {
        await this.storage.eliminarFoto(oldPath);
      }
    }

    await this.vehiculos.actualizar(idVehiculo, { foto_url: null });
  }

  /** Rejects a `id_cliente` that does not match an existing customer. */
  private async asegurarClienteExiste(idCliente: number): Promise<void> {
    const cliente = await this.clientes.obtenerPorId(idCliente);

    if (cliente === null) {
      throw ApiError.notFound("Cliente no encontrado", [
        `No existe un cliente con el id ${idCliente}.`,
      ]);
    }
  }

  /**
   * Rejects a plate already taken by a different vehicle.
   *
   * `idExcluido` is the vehicle being updated, so re-saving it without changing
   * the plate is not treated as a conflict.
   */
  private async asegurarPlacaUnica(placa: string, idExcluido: number | undefined): Promise<void> {
    const existente = await this.vehiculos.obtenerPorPlaca(placa, idExcluido);

    if (existente !== null) {
      throw ApiError.conflict("La placa ya está registrada", [
        `Ya existe un vehículo con la placa ${placa}.`,
      ]);
    }
  }
}
