import { beforeEach, describe, expect, it, vi } from "vitest";
import type { InventarioService } from "@/inventario/application/use-cases/inventario.service";

/** Byte-level approval of the stock and movement reads after the port change. */
const estado = vi.hoisted(() => ({
  getUser: vi.fn(), requireRole: vi.fn(), stock: vi.fn(), movimientos: vi.fn(),
}));
vi.mock("@/inventario/application/use-cases/inventario.service", () => ({
  InventarioService: class {
    stockRepuesto(...a: Parameters<InventarioService["stockRepuesto"]>) { return estado.stock(...a); }
    listarMovimientos(...a: Parameters<InventarioService["listarMovimientos"]>) {
      return estado.movimientos(...a);
    }
  },
}));
vi.mock("@/lib/auth/get-user", () => ({ getUser: estado.getUser }));
vi.mock("@/lib/auth/permissions", () => ({ requireRole: estado.requireRole }));

import { NextRequest } from "next/server";
import { GET as getMovimientos } from "@/app/api/inventario/movimientos/route";
import { GET as getStock } from "@/app/api/inventario/stock/[id]/route";

const stock = {
  id_repuesto: 10, nombre: "Filtro", tipo: "FILTROS", marca: null, unidad_medida: null,
  stock_minimo: 2, precio_compra: 10, precio_venta: 50, stock_actual: 5, stock_bajo: false,
};
const movimiento = {
  id: 1, id_repuesto: 10, tipo: "ENTRADA", cantidad: 5, fecha: "2026-01-02T00:00:00Z",
  motivo: null, created_at: "2026-01-02T00:00:00Z",
};
const sobre = (data: unknown, message: string) =>
  `{"success":true,"data":${JSON.stringify(data)},"message":"${message}"}`;

beforeEach(() => {
  vi.clearAllMocks();
  estado.getUser.mockResolvedValue({ userId: "a", email: "a@x.com", role: "CLIENTE" });
  estado.requireRole.mockResolvedValue(undefined);
  estado.stock.mockResolvedValue(stock);
  estado.movimientos.mockResolvedValue({ data: [movimiento], total: 1 });
});

describe("inventario wire snapshot", () => {
  it("keeps the single-part stock response byte-stable", async () => {
    const r = await getStock(new NextRequest("http://localhost/api/inventario/stock/10"), { params: { id: "10" } });
    expect(r.status).toBe(200);
    expect(await r.text()).toBe(sobre(stock, "Stock del repuesto obtenido"));
    expect(estado.stock).toHaveBeenCalledWith(10);
  });
  it("keeps the paged movement response byte-stable", async () => {
    const r = await getMovimientos(new NextRequest("http://localhost/api/inventario/movimientos?id_repuesto=10&limit=2"));
    expect(r.status).toBe(200);
    expect(await r.text()).toBe(sobre(
      { data: [movimiento], meta: { total: 1, limit: 2, offset: 0 } },
      "Movimientos de inventario obtenidos"
    ));
    expect(estado.movimientos).toHaveBeenCalledWith(
      { from: 0, to: 1, limit: 2, offset: 0 }, 10
    );
  });
});
