import { describe, expect, it, vi } from "vitest";

import { ListarClientes } from "@/cliente/application/use-cases/listar-clientes";
import type { ClientePort } from "@/cliente/domain/ports/cliente";
import { SupabaseClienteRepository } from "@/cliente/infrastructure/repositories/supabase-cliente.repository";
import type { ClienteConHistorial } from "@/cliente/infrastructure/persistence/cliente.repository";
import type { ClienteRow } from "@/lib/supabase/types";
import { ClienteService } from "@/cliente/application/use-cases/cliente.service";

type ClientePuerto = ClientePort<Omit<ClienteConHistorial, "cliente">>;

const fila: ClienteRow = {
  id: 7,
  nombres: "Ana",
  apellidos: "Pérez",
  telefono: "76268556",
  email: "ana@example.com",
  direccion: null,
  auth_uid: null,
  rango: null,
  created_at: "2026-01-01T00:00:00.000Z",
};

/** Compile-time contract: the double must satisfy every method the service uses. */
function crearDoble() {
  return {
    listar: vi.fn().mockResolvedValue({ data: [fila], total: 1 }),
    obtenerPorId: vi.fn().mockResolvedValue(fila),
    obtenerPorEmail: vi.fn().mockResolvedValue(null),
    buscarPorLocalParteEmail: vi.fn().mockResolvedValue([]),
    buscarPorTelefono: vi.fn().mockResolvedValue([]),
    buscarPorTokensNombre: vi.fn().mockResolvedValue([]),
    crear: vi.fn().mockResolvedValue(fila),
    actualizar: vi.fn().mockResolvedValue(fila),
    eliminar: vi.fn().mockResolvedValue(true),
    obtenerConHistorial: vi.fn().mockResolvedValue({
      cliente: fila,
      vehiculos: [],
      citas: [],
      servicios: [],
      consumos: [],
    } satisfies ClienteConHistorial),
  } satisfies ClientePuerto;
}

describe("ClientePort contract", () => {
  it("maps a page returned through the port into the public DTO", async () => {
    const doble = crearDoble();
    const servicio = new ClienteService(doble);

    const resultado = await servicio.listar({ from: 0, to: 9, limit: 10, offset: 0 }, "ana");

    expect(doble.listar).toHaveBeenCalledWith({ from: 0, to: 9 }, "ana");
    expect(resultado.total).toBe(1);
    expect(resultado.data[0].nombre).toBe("Ana Pérez");
  });

  it("keeps the use case result identical to a direct port call", async () => {
    const doble = crearDoble();
    const adaptador = new SupabaseClienteRepository(doble) satisfies ClientePuerto;
    const casoDeUso = new ListarClientes(adaptador);
    const esperado = await doble.listar({ from: 0, to: 9 }, "ana");

    const obtenido = await casoDeUso.execute({ from: 0, to: 9 }, "ana");

    expect(obtenido).toEqual(esperado);
    expect(doble.listar).toHaveBeenCalledWith({ from: 0, to: 9 }, "ana");
  });

  it("maps a row read through the port into the public DTO", async () => {
    const doble = crearDoble();

    const dto = await new ClienteService(doble).obtener(7);

    expect(doble.obtenerPorId).toHaveBeenCalledWith(7);
    expect(dto.nombre).toBe("Ana Pérez");
  });

  it("reports a missing row as 404 with the existing message", async () => {
    const doble = crearDoble();
    doble.obtenerPorId.mockResolvedValueOnce(null);

    await expect(new ClienteService(doble).obtener(8)).rejects.toMatchObject({
      statusCode: 404,
      message: "Cliente no encontrado",
    });
  });

  it("merges duplicate signals from the port lookups", async () => {
    const doble = crearDoble();
    doble.buscarPorTelefono.mockResolvedValueOnce([{ ...fila, id: 9 }]);

    const candidatos = await new ClienteService(doble).detectarPosiblesDuplicados({
      nombre: "Ana Pérez",
      telefono: "76268556",
      email: "ana@otro.test",
    });

    expect(candidatos).toHaveLength(1);
    expect(candidatos[0]).toMatchObject({ id: 9, telefono: "76268556" });
    expect(candidatos[0].senales).toContain("telefono");
  });

  const crearInput = {
    nombres: "Ana",
    apellidos: "Pérez",
    telefono: "76268556",
    email: "ana@example.com",
  };

  it("writes through the port without a repository coercion", async () => {
    const doble = crearDoble();

    const dto = await new ClienteService(doble).crear(crearInput, { forzar: true });

    expect(doble.crear).toHaveBeenCalledWith({
      ...crearInput,
      direccion: null,
      rango: null,
    });
    expect(dto.nombre).toBe("Ana Pérez");
  });

  it("keeps the exact-duplicate email conflict before writing", async () => {
    const doble = crearDoble();
    doble.obtenerPorEmail.mockResolvedValueOnce({ ...fila, id: 42 });

    await expect(new ClienteService(doble).crear(crearInput)).rejects.toMatchObject({
      statusCode: 409,
      code: "CONFLICT",
    });
    expect(doble.crear).not.toHaveBeenCalled();
  });

  it("forwards only the changed fields on update", async () => {
    const doble = crearDoble();

    const dto = await new ClienteService(doble).actualizar(7, { nombres: "Ana María" });

    expect(doble.actualizar).toHaveBeenCalledWith(7, { nombres: "Ana María" });
    expect(dto.nombre).toBe("Ana Pérez");
  });

  it("delegates writes and deletes to the injected repository", async () => {
    const doble = crearDoble();
    const adaptador = new SupabaseClienteRepository(doble) satisfies ClientePuerto;

    const creado = await adaptador.crear(crearInput);
    const eliminado = await adaptador.eliminar(7);

    expect(doble.crear).toHaveBeenCalledWith(crearInput);
    expect(creado).toEqual(fila);
    expect(doble.eliminar).toHaveBeenCalledWith(7);
    expect(eliminado).toBe(true);
  });
});
