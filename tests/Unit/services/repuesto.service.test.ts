import { describe, expect, it, vi } from "vitest";

import { RepuestoService } from "@/lib/services/repuesto.service";
import type { RepuestoRepository } from "@/lib/repositories";
import type { RepuestoInsumoRow } from "@/lib/supabase/types";

// ---------------------------------------------------------------------------
// Fakes
// ---------------------------------------------------------------------------

function repuestoRow(over: Partial<RepuestoInsumoRow> = {}): RepuestoInsumoRow {
  return {
    id: 10,
    nombre: "Filtro",
    tipo: "FILTROS",
    marca: null,
    nro_parte: null,
    tamano: null,
    modelo_aplica: null,
    unidad_medida: null,
    stock_minimo: 0,
    precio_compra: 10,
    precio_venta: 50,
    cantidad_maxima: null,
    created_at: "2026-01-01T00:00:00Z",
    ...over,
  } as unknown as RepuestoInsumoRow;
}

function makeRepo(over: Record<string, unknown> = {}) {
  return {
    listar: vi.fn().mockResolvedValue({ data: [], total: 0 }),
    obtenerPorId: vi.fn().mockResolvedValue(repuestoRow()),
    obtenerPorNombre: vi.fn().mockResolvedValue(null),
    crear: vi.fn(),
    actualizar: vi.fn(),
    eliminar: vi.fn().mockResolvedValue(true),
    listarMovimientos: vi.fn().mockResolvedValue([]),
    ...over,
  };
}

function build(repo = makeRepo()) {
  const service = new RepuestoService(repo as unknown as RepuestoRepository);
  return { service, repo };
}

// ---------------------------------------------------------------------------

describe("RepuestoService.crear (cantidad_maxima)", () => {
  it("persists the configured limit", async () => {
    const { service, repo } = build();
    repo.crear.mockResolvedValue(repuestoRow({ cantidad_maxima: 4 }));

    await service.crear({
      nombre: "Neumático",
      tipo: "OTROS",
      // The minimum stock is a 1..15 range now, so 0 is no longer a valid payload.
      stock_minimo: 1,
      precio_compra: 10,
      precio_venta: 50,
      cantidad_maxima: 4,
    });

    expect(repo.crear).toHaveBeenCalledWith(
      expect.objectContaining({ cantidad_maxima: 4 })
    );
  });

  it("stores null when the payload omits the limit", async () => {
    const { service, repo } = build();
    repo.crear.mockResolvedValue(repuestoRow());

    await service.crear({
      nombre: "Filtro",
      tipo: "FILTROS",
      // Same 1..15 floor: the fixture must satisfy the current schema.
      stock_minimo: 1,
      precio_compra: 10,
      precio_venta: 50,
    });

    expect(repo.crear).toHaveBeenCalledWith(
      expect.objectContaining({ cantidad_maxima: null })
    );
  });
});

describe("RepuestoService.actualizar (cantidad_maxima)", () => {
  it("persists a new limit", async () => {
    const { service, repo } = build();
    repo.actualizar.mockResolvedValue(repuestoRow({ cantidad_maxima: 1 }));

    await service.actualizar(10, { cantidad_maxima: 1 });

    expect(repo.actualizar).toHaveBeenCalledWith(10, { cantidad_maxima: 1 });
  });

  it("clears the limit when null is sent", async () => {
    const { service, repo } = build();
    repo.actualizar.mockResolvedValue(repuestoRow({ cantidad_maxima: null }));

    await service.actualizar(10, { cantidad_maxima: null });

    expect(repo.actualizar).toHaveBeenCalledWith(10, { cantidad_maxima: null });
  });

  it("leaves the limit untouched when the payload omits it", async () => {
    const { service, repo } = build();
    repo.actualizar.mockResolvedValue(repuestoRow());

    await service.actualizar(10, { precio_venta: 200 });

    expect(repo.actualizar).toHaveBeenCalledWith(10, { precio_venta: 200 });
  });
});

/**
 * The catalogue stores both prices, so the buying price must stay BELOW the
 * selling price. The schema covers a full payload (create, or an update that
 * carries both fields); the service covers the partial case, where one half of
 * the pair has to be read from the stored row.
 */
describe("RepuestoService (precio de compra < precio de venta)", () => {
  const base = { nombre: "Filtro", tipo: "FILTROS", stock_minimo: 1 };

  it("rejects a create where the buying price reaches the selling price", async () => {
    const { service, repo } = build();

    await expect(
      service.crear({ ...base, precio_compra: 50, precio_venta: 50 })
    ).rejects.toThrow();
    expect(repo.crear).not.toHaveBeenCalled();
  });

  it("rejects zero as the buying price", async () => {
    const { service, repo } = build();

    await expect(
      service.crear({ ...base, precio_compra: 0, precio_venta: 50 })
    ).rejects.toThrow();
    expect(repo.crear).not.toHaveBeenCalled();
  });

  it("rejects a negative buying price", async () => {
    const { service, repo } = build();

    await expect(
      service.crear({ ...base, precio_compra: -1, precio_venta: 50 })
    ).rejects.toThrow();
    expect(repo.crear).not.toHaveBeenCalled();
  });

  it("rejects a buying price below 1", async () => {
    const { service, repo } = build();

    await expect(
      service.crear({ ...base, precio_compra: 0.5, precio_venta: 50 })
    ).rejects.toThrow();
    expect(repo.crear).not.toHaveBeenCalled();
  });

  it("accepts a buying price of exactly 1", async () => {
    const { service, repo } = build();
    repo.crear.mockResolvedValue(repuestoRow({ precio_compra: 1 }));

    await service.crear({ ...base, precio_compra: 1, precio_venta: 50 });

    expect(repo.crear).toHaveBeenCalledWith(
      expect.objectContaining({ precio_compra: 1, precio_venta: 50 })
    );
  });

  it("rejects an update that raises the buying price to the stored selling price", async () => {
    const { service, repo } = build(); // stored row: compra 10, venta 50

    await expect(service.actualizar(10, { precio_compra: 50 })).rejects.toThrow();
    expect(repo.actualizar).not.toHaveBeenCalled();
  });

  it("rejects an update that lowers the selling price below the stored buying price", async () => {
    const { service, repo } = build(); // stored row: compra 10, venta 50

    await expect(service.actualizar(10, { precio_venta: 5 })).rejects.toThrow();
    expect(repo.actualizar).not.toHaveBeenCalled();
  });

  it("accepts an update that keeps the buying price below the selling price", async () => {
    const { service, repo } = build();
    repo.actualizar.mockResolvedValue(repuestoRow({ precio_compra: 20, precio_venta: 60 }));

    await service.actualizar(10, { precio_compra: 20, precio_venta: 60 });

    expect(repo.actualizar).toHaveBeenCalledWith(10, {
      precio_compra: 20,
      precio_venta: 60,
    });
  });

  it("rejects an update that sets the buying price to zero", async () => {
    const { service, repo } = build(); // stored row: compra 10, venta 50

    await expect(service.actualizar(10, { precio_compra: 0 })).rejects.toThrow();
    expect(repo.actualizar).not.toHaveBeenCalled();
  });

  it("rejects an update that sets the buying price below 1", async () => {
    const { service, repo } = build(); // stored row: compra 10, venta 50

    await expect(service.actualizar(10, { precio_compra: 0.99 })).rejects.toThrow();
    expect(repo.actualizar).not.toHaveBeenCalled();
  });

  it("rejects zero as the selling price on create", async () => {
    const { service, repo } = build();

    await expect(
      service.crear({ ...base, precio_compra: 1, precio_venta: 0 })
    ).rejects.toThrow();
    expect(repo.crear).not.toHaveBeenCalled();
  });

  it("rejects a negative selling price on create", async () => {
    const { service, repo } = build();

    await expect(
      service.crear({ ...base, precio_compra: 1, precio_venta: -5 })
    ).rejects.toThrow();
    expect(repo.crear).not.toHaveBeenCalled();
  });

  it("rejects a selling price below 1 on create", async () => {
    const { service, repo } = build();

    await expect(
      service.crear({ ...base, precio_compra: 1, precio_venta: 0.5 })
    ).rejects.toThrow();
    expect(repo.crear).not.toHaveBeenCalled();
  });

  it("rejects a create where both prices equal the minimum of 1", async () => {
    const { service, repo } = build();

    await expect(
      service.crear({ ...base, precio_compra: 1, precio_venta: 1 })
    ).rejects.toThrow();
    expect(repo.crear).not.toHaveBeenCalled();
  });

  it("accepts the smallest valid pair: 1 and 1.01", async () => {
    const { service, repo } = build();
    repo.crear.mockResolvedValue(repuestoRow({ precio_compra: 1, precio_venta: 1.01 }));

    await service.crear({ ...base, precio_compra: 1, precio_venta: 1.01 });

    expect(repo.crear).toHaveBeenCalledWith(
      expect.objectContaining({ precio_compra: 1, precio_venta: 1.01 })
    );
  });

  it("rejects an update that sets the selling price to zero", async () => {
    const { service, repo } = build(); // stored row: compra 10, venta 50

    await expect(service.actualizar(10, { precio_venta: 0 })).rejects.toThrow();
    expect(repo.actualizar).not.toHaveBeenCalled();
  });

  it("rejects an update that sets a negative selling price", async () => {
    const { service, repo } = build(); // stored row: compra 10, venta 50

    await expect(service.actualizar(10, { precio_venta: -1 })).rejects.toThrow();
    expect(repo.actualizar).not.toHaveBeenCalled();
  });

  it("rejects an update that makes both prices equal", async () => {
    const { service, repo } = build(); // stored row: compra 10, venta 50

    await expect(
      service.actualizar(10, { precio_compra: 50, precio_venta: 50 })
    ).rejects.toThrow();
    expect(repo.actualizar).not.toHaveBeenCalled();
  });

  it("rejects any edit when the stored row already violates the rule", async () => {
    const { service, repo } = build();
    // The rule is absolute: an invalid stored row must be fixed, not renamed.
    repo.obtenerPorId.mockResolvedValue(repuestoRow({ precio_compra: 80, precio_venta: 50 }));

    await expect(service.actualizar(10, { nombre: "Otro" })).rejects.toThrow();
    expect(repo.actualizar).not.toHaveBeenCalled();
  });

  it("accepts a rename when the stored prices satisfy the rule", async () => {
    const { service, repo } = build();
    repo.actualizar.mockResolvedValue(repuestoRow({ nombre: "Otro" }));

    await service.actualizar(10, { nombre: "Otro" });

    expect(repo.actualizar).toHaveBeenCalledWith(10, { nombre: "Otro" });
  });
});
