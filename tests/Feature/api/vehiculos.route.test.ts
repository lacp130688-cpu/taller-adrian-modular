import { beforeEach, describe, expect, it, vi } from "vitest";

const { vehiculoMock, getUserMock } = vi.hoisted(() => ({
  vehiculoMock: { listar: vi.fn(), listarPorCliente: vi.fn() },
  getUserMock: vi.fn(),
}));

vi.mock("@/vehiculo/application/use-cases/vehiculo.service", () => ({
  VehiculoService: class {
    constructor() {
      return vehiculoMock;
    }
  },
}));
vi.mock("@/lib/auth/get-user", () => ({ getUser: getUserMock }));

import { NextRequest } from "next/server";

import { GET } from "@/app/api/vehiculos/route";

const admin = { userId: "a", email: "a@x.com", role: "ADMIN" };

function get(url = "http://localhost/api/vehiculos") {
  return new NextRequest(url, { method: "GET" });
}

const paginaPorDefecto = { from: 0, to: 49, limit: 50, offset: 0 };

beforeEach(() => vi.clearAllMocks());

describe("GET /api/vehiculos", () => {
  it("forwards the buscar term to the service", async () => {
    getUserMock.mockResolvedValue(admin);
    vehiculoMock.listar.mockResolvedValue({ data: [], total: 0 });

    const response = await GET(get("http://localhost/api/vehiculos?buscar=ABC"));

    expect(response.status).toBe(200);
    expect(vehiculoMock.listar).toHaveBeenCalledWith(paginaPorDefecto, "ABC");
  });

  it("honours the requested page window alongside the term", async () => {
    getUserMock.mockResolvedValue(admin);
    vehiculoMock.listar.mockResolvedValue({ data: [], total: 0 });

    await GET(get("http://localhost/api/vehiculos?limit=10&offset=10&buscar=Ana"));

    expect(vehiculoMock.listar).toHaveBeenCalledWith(
      { from: 10, to: 19, limit: 10, offset: 10 },
      "Ana"
    );
  });

  it("omits the term when buscar is absent", async () => {
    getUserMock.mockResolvedValue(admin);
    vehiculoMock.listar.mockResolvedValue({ data: [], total: 0 });

    await GET(get());

    expect(vehiculoMock.listar).toHaveBeenCalledWith(paginaPorDefecto, undefined);
  });

  it("treats a blank buscar as absent", async () => {
    getUserMock.mockResolvedValue(admin);
    vehiculoMock.listar.mockResolvedValue({ data: [], total: 0 });

    await GET(get("http://localhost/api/vehiculos?buscar=%20%20"));

    expect(vehiculoMock.listar).toHaveBeenCalledWith(paginaPorDefecto, undefined);
  });

  it("reports the FILTERED total in meta with the effective page values", async () => {
    getUserMock.mockResolvedValue(admin);
    vehiculoMock.listar.mockResolvedValue({
      data: [{ id: 12, placa: "ABC999", id_cliente: 7 }],
      total: 3,
    });

    const response = await GET(get("http://localhost/api/vehiculos?limit=10&offset=10&buscar=ABC"));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.meta).toEqual({ total: 3, limit: 10, offset: 10 });
    expect(body.data.data).toEqual([{ id: 12, placa: "ABC999", id_cliente: 7 }]);
  });

  it("keeps id_cliente mode unchanged when a term is also present", async () => {
    getUserMock.mockResolvedValue(admin);
    vehiculoMock.listarPorCliente.mockResolvedValue([]);

    const response = await GET(get("http://localhost/api/vehiculos?id_cliente=4&buscar=Ana"));

    expect(response.status).toBe(200);
    expect(vehiculoMock.listarPorCliente).toHaveBeenCalledWith(4);
    expect(vehiculoMock.listar).not.toHaveBeenCalled();
  });
});
