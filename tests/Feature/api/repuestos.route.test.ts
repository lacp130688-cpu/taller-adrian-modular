import { beforeEach, describe, expect, it, vi } from "vitest";

const { repuestoMock, getUserMock } = vi.hoisted(() => ({
  repuestoMock: { crear: vi.fn(), actualizar: vi.fn(), listar: vi.fn(), obtener: vi.fn() },
  getUserMock: vi.fn(),
}));

vi.mock("@/inventario/application/use-cases/repuesto.service", () => ({
  RepuestoService: class {
    constructor() {
      return repuestoMock;
    }
  },
}));
vi.mock("@/lib/auth/get-user", () => ({ getUser: getUserMock }));

import { NextRequest } from "next/server";

import { POST } from "@/app/api/repuestos/route";
import { PATCH } from "@/app/api/repuestos/[id]/route";

const admin = { userId: "a", email: "a@x.com", role: "ADMIN" };

const BASE = {
  nombre: "Filtro aceite",
  tipo: "FILTROS",
  stock_minimo: 1,
};

function post(body: unknown) {
  return new NextRequest("http://localhost/api/repuestos", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function patch(body: unknown) {
  return new NextRequest("http://localhost/api/repuestos/10", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const params = { params: { id: "10" } };

beforeEach(() => vi.clearAllMocks());

describe("POST /api/repuestos - price rule", () => {
  it.each([
    ["buying price zero", 0, 50],
    ["buying price negative", -1, 50],
    ["buying price below 1", 0.99, 50],
    ["buying price equal to selling price", 50, 50],
    ["buying price above selling price", 80, 50],
    ["both prices equal to the minimum", 1, 1],
    ["selling price zero", 1, 0],
    ["selling price negative", 1, -5],
    ["selling price below 1", 1, 0.5],
  ])("rejects %s", async (_label, precio_compra, precio_venta) => {
    getUserMock.mockResolvedValue(admin);

    const response = await POST(post({ ...BASE, precio_compra, precio_venta }));

    expect(response.status).toBe(400);
    expect(repuestoMock.crear).not.toHaveBeenCalled();
  });

  it("rejects a buying price equal to the selling price with a message about the selling side", async () => {
    getUserMock.mockResolvedValue(admin);

    const response = await POST(post({ ...BASE, precio_compra: 50, precio_venta: 50 }));
    const body = await response.json();

    expect(body.error.details.join(" ")).toContain("mayor que el precio de compra");
  });

  it("rejects a buying price below 1 with a message about the minimum", async () => {
    getUserMock.mockResolvedValue(admin);

    const response = await POST(post({ ...BASE, precio_compra: 0.5, precio_venta: 50 }));
    const body = await response.json();

    expect(body.error.details.join(" ")).toContain("mayor o igual a 1");
  });

  it("accepts the smallest valid pair: 1 and 1.01", async () => {
    getUserMock.mockResolvedValue(admin);
    repuestoMock.crear.mockResolvedValue({ id: 1 });

    const response = await POST(post({ ...BASE, precio_compra: 1, precio_venta: 1.01 }));

    expect(response.status).toBe(201);
    expect(repuestoMock.crear).toHaveBeenCalledWith(
      expect.objectContaining({ precio_compra: 1, precio_venta: 1.01 })
    );
  });

  it("accepts a normal pair", async () => {
    getUserMock.mockResolvedValue(admin);
    repuestoMock.crear.mockResolvedValue({ id: 1 });

    const response = await POST(post({ ...BASE, precio_compra: 20, precio_venta: 50 }));

    expect(response.status).toBe(201);
    expect(repuestoMock.crear).toHaveBeenCalledWith(
      expect.objectContaining({ precio_compra: 20, precio_venta: 50 })
    );
  });
});

describe("PATCH /api/repuestos/[id] - price rule", () => {
  it.each([
    ["buying price zero", { precio_compra: 0 }],
    ["buying price negative", { precio_compra: -10 }],
    ["buying price below 1", { precio_compra: 0.99 }],
    ["selling price zero", { precio_venta: 0 }],
    ["selling price negative", { precio_venta: -10 }],
    ["selling price below 1", { precio_venta: 0.5 }],
    ["both prices equal", { precio_compra: 60, precio_venta: 60 }],
    ["buying price above selling price", { precio_compra: 90, precio_venta: 60 }],
  ])("rejects an update with %s", async (_label, body) => {
    getUserMock.mockResolvedValue(admin);

    const response = await PATCH(patch(body), params);

    expect(response.status).toBe(400);
    expect(repuestoMock.actualizar).not.toHaveBeenCalled();
  });

  it("accepts a single valid price field", async () => {
    getUserMock.mockResolvedValue(admin);
    repuestoMock.actualizar.mockResolvedValue({ id: 10 });

    const response = await PATCH(patch({ precio_compra: 30 }), params);

    expect(response.status).toBe(200);
    expect(repuestoMock.actualizar).toHaveBeenCalledWith(10, { precio_compra: 30 });
  });
});
