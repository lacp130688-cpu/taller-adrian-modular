import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { calcularStockActual, esStockBajo } from "@/lib/utils/stock";

describe("calcularStockActual", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("derives stock as ENTRADA minus SALIDA", () => {
    expect(
      calcularStockActual([
        { tipo: "ENTRADA", cantidad: 10 },
        { tipo: "SALIDA", cantidad: 3 },
        { tipo: "ENTRADA", cantidad: 5 },
      ])
    ).toBe(12);
  });

  it("returns 0 for an empty ledger", () => {
    expect(calcularStockActual([])).toBe(0);
  });

  it("allows a negative result when more was sold than received", () => {
    expect(calcularStockActual([{ tipo: "SALIDA", cantidad: 5 }])).toBe(-5);
  });

  it("ignores an unknown movement type and warns instead of skewing the total", () => {
    const result = calcularStockActual([
      { tipo: "ENTRADA", cantidad: 4 },
      // Casting an out-of-domain value to prove the defensive branch.
      { tipo: "AJUSTE" as "ENTRADA", cantidad: 100 },
    ]);

    expect(result).toBe(4);
    expect(console.warn).toHaveBeenCalled();
  });
});

describe("esStockBajo", () => {
  it("flags a part at or below its reorder threshold", () => {
    expect(esStockBajo(5, 5)).toBe(true);
    expect(esStockBajo(2, 5)).toBe(true);
    expect(esStockBajo(6, 5)).toBe(false);
  });
});
