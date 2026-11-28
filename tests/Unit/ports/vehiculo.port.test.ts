import { describe, expect, it, vi } from "vitest";
import { BuscarVehiculos } from "@/vehiculo/application/use-cases/buscar-vehiculos";
import type { AlmacenamientoFotosPort, VehiculoRepositoryPort } from "@/vehiculo/domain/ports/vehiculo";
import type { ClienteRepository } from "@/cliente/infrastructure/persistence/cliente.repository";
import { SupabaseAlmacenamientoFotos } from "@/vehiculo/infrastructure/repositories/supabase-vehiculo-fotos.adapter";
import { SupabaseVehiculoRepository } from "@/vehiculo/infrastructure/repositories/supabase-vehiculo.adapter";
import type { VehiculoConHistorial } from "@/vehiculo/infrastructure/persistence/vehiculo.repository";
import type { VehiculoRow } from "@/lib/supabase/types";
import type { VehiculoPuerto } from "@/vehiculo/application/use-cases/vehiculo.service";
import { VehiculoService } from "@/vehiculo/application/use-cases/vehiculo.service";
const fila: VehiculoRow = { id: 12, id_cliente: 7, placa: "ABC999", marca: null, modelo: null, anio: 2020, color: null, foto_url: null, created_at: "2026-01-01T00:00:00.000Z" };
const otra: VehiculoRow = { ...fila, id: 13, placa: "XYZ123", id_cliente: 8 };
const pagina = { data: [fila], total: 3 };
const subida = { path: "fotos/12.jpg", url: "https://example.test/storage/v1/object/public/vehiculos/fotos/12.jpg" };
function crearVehiculos() {
  return {
    listar: vi.fn().mockResolvedValue(pagina),
    listarPorCliente: vi.fn().mockResolvedValue(pagina),
    obtenerPorId: vi.fn().mockResolvedValue(fila),
    obtenerPorPlaca: vi.fn().mockResolvedValue(null),
    obtenerPorCliente: vi.fn().mockResolvedValue([fila]),
    crear: vi.fn().mockResolvedValue(fila),
    actualizar: vi.fn().mockResolvedValue(fila),
    eliminar: vi.fn().mockResolvedValue(true),
    obtenerConHistorial: vi.fn().mockResolvedValue({ vehiculo: fila, citas: [], servicios: [], consumos: [] } satisfies VehiculoConHistorial),
  } satisfies VehiculoPuerto;
}
function crearFotos() {
  return {
    subirFotoVehiculo: vi.fn().mockResolvedValue(subida),
    eliminarFoto: vi.fn().mockResolvedValue(undefined),
    obtenerFotoPublica: vi.fn().mockResolvedValue(Buffer.from("image")),
  } satisfies AlmacenamientoFotosPort;
}
describe("VehiculoPort contract", () => {
  it("searches through the use case and the adapter with identical output", async () => {
    const doble = crearVehiculos();
    const adaptador = new SupabaseVehiculoRepository(doble) satisfies VehiculoRepositoryPort;
    const casoDeUso = new BuscarVehiculos(adaptador);
    const buscado = await casoDeUso.execute({ from: 10, to: 19 }, "ABC");
    const sinTermino = await casoDeUso.execute({ from: 0, to: 9 });
    expect(buscado).toEqual(await doble.listar({ from: 10, to: 19 }, "ABC"));
    expect(sinTermino).toEqual(pagina);
    expect(doble.listar).toHaveBeenCalledWith({ from: 10, to: 19 }, "ABC");
    expect(doble.listar).toHaveBeenCalledWith({ from: 0, to: 9 }, undefined);
  });
  it("reads each customer's fleet through the same port", async () => {
    const doble = crearVehiculos();
    doble.listarPorCliente.mockResolvedValueOnce({ data: [otra], total: 1 });
    const casoDeUso = new BuscarVehiculos(doble);
    const primero = await casoDeUso.porCliente(7, { from: 0, to: 9 });
    const segundo = await casoDeUso.porCliente(8, { from: 0, to: 9 });
    expect(primero.data[0].placa).toBe("XYZ123");
    expect(segundo.data[0].placa).toBe("ABC999");
    expect(doble.listarPorCliente).toHaveBeenCalledWith(7, { from: 0, to: 9 });
    expect(doble.listarPorCliente).toHaveBeenCalledWith(8, { from: 0, to: 9 });
  });
  it("keeps service reads and photo upload on the injected ports", async () => {
    const vehiculos = crearVehiculos();
    const fotos = crearFotos();
    const adaptadorFotos = new SupabaseAlmacenamientoFotos(fotos) satisfies AlmacenamientoFotosPort;
    const servicio = new VehiculoService(vehiculos, {} as ClienteRepository, adaptadorFotos);
    vehiculos.obtenerPorId.mockResolvedValueOnce({ ...fila, foto_url: subida.url });
    const buscado = await servicio.listar({ from: 0, to: 9, limit: 10, offset: 0 }, "ABC");
    const propio = await servicio.listarDeCliente(7, { from: 0, to: 9, limit: 10, offset: 0 });
    const buffer = Buffer.from("image");
    const subido = await servicio.subirFoto(12, buffer, "image/png");
    expect(buscado.total).toBe(3);
    expect(propio.data).toEqual([fila]);
    expect(vehiculos.listar).toHaveBeenCalledWith({ from: 0, to: 9 }, "ABC");
    expect(vehiculos.listarPorCliente).toHaveBeenCalledWith(7, { from: 0, to: 9 });
    expect(fotos.subirFotoVehiculo).toHaveBeenCalledWith(12, buffer, "image/png");
    expect(fotos.eliminarFoto).toHaveBeenCalledWith("fotos/12.jpg");
    expect(vehiculos.actualizar).toHaveBeenCalledWith(12, { foto_url: subida.url });
    expect(subido.foto_url).toBe(subida.url);
  });
  it("preserves the 404 messages for missing and foreign vehicles", async () => {
    const doble = crearVehiculos();
    const servicio = new VehiculoService(doble, {} as ClienteRepository, crearFotos());
    doble.obtenerPorId.mockResolvedValueOnce(null);
    await expect(servicio.obtener(99)).rejects.toMatchObject({ statusCode: 404, message: "Vehículo no encontrado" });
    doble.obtenerPorId.mockResolvedValueOnce({ ...fila, id_cliente: 8 });
    await expect(servicio.obtenerDeCliente(7, 12)).rejects.toMatchObject({ statusCode: 404, message: "Vehículo no encontrado" });
  });
});
