import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VehiculoService } from "@/vehiculo/application/use-cases/vehiculo.service";
/** Byte-level approval of the two vehicle reads touched by the ports refactor. */
const estado = vi.hoisted(() => ({
  listar: vi.fn(),
  listarDeCliente: vi.fn(),
  getUser: vi.fn(),
  requireClienteId: vi.fn(),
}));
vi.mock("@/vehiculo/application/use-cases/vehiculo.service", () => ({
  VehiculoService: class {
    listar(...args: Parameters<VehiculoService["listar"]>) {
      return estado.listar(...args);
    }
    listarDeCliente(...args: Parameters<VehiculoService["listarDeCliente"]>) {
      return estado.listarDeCliente(...args);
    }
  },
}));
vi.mock("@/lib/auth/get-user", () => ({ getUser: estado.getUser }));
vi.mock("@/lib/auth/own", () => ({ requireClienteId: estado.requireClienteId }));
import { NextRequest } from "next/server";
import { GET as getVehiculos } from "@/app/api/vehiculos/route";
import { GET as getMisVehiculos } from "@/app/api/mis-vehiculos/route";
const fila = {
  id: 12,
  id_cliente: 7,
  placa: "ABC999",
  marca: null,
  modelo: null,
  anio: 2020,
  color: null,
  foto_url: null,
  created_at: "2026-01-01T00:00:00.000Z",
};
const filaSerializada = JSON.stringify(fila);
beforeEach(() => {
  vi.clearAllMocks();
  estado.getUser.mockResolvedValue({ userId: "a", email: "a@x.com", role: "ADMIN" });
  estado.requireClienteId.mockResolvedValue(7);
  estado.listar.mockResolvedValue({ data: [fila], total: 3 });
  estado.listarDeCliente.mockResolvedValue({ data: [fila], total: 3 });
});
describe("vehiculo wire snapshot", () => {
  it("keeps the searched page response byte-stable", async () => {
    const response = await getVehiculos(
      new NextRequest("http://localhost/api/vehiculos?limit=10&offset=0&buscar=ABC")
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(
      `{"success":true,"data":{"data":[${filaSerializada}],"meta":{"total":3,"limit":10,"offset":0}},"message":"Vehículos obtenidos"}`
    );
    expect(estado.listar).toHaveBeenCalledWith({ from: 0, to: 9, limit: 10, offset: 0 }, "ABC");
  });
  it("keeps the caller's own fleet response byte-stable", async () => {
    const response = await getMisVehiculos(
      new NextRequest("http://localhost/api/mis-vehiculos?limit=10&offset=10")
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(
      `{"success":true,"data":{"data":[${filaSerializada}],"meta":{"total":3,"limit":10,"offset":10}},"message":"Mis vehículos obtenidos"}`
    );
    expect(estado.requireClienteId).toHaveBeenCalledTimes(1);
  });
});
