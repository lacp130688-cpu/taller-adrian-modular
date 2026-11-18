import { describe, expect, it } from "vitest";

import { calcularTotalMateriales, calcularTotalServicio, redondearMoneda } from "@/lib/utils/costos";

describe("redondearMoneda", () => {
  it("rounds to two decimals", () => {
    expect(redondearMoneda(103.99999999999999)).toBe(104);
    expect(redondearMoneda(1.005)).toBe(1.01);
    expect(redondearMoneda(2.344)).toBe(2.34);
  });

  it("returns 0 for non-finite input", () => {
    expect(redondearMoneda(Number.NaN)).toBe(0);
    expect(redondearMoneda(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("calcularTotalMateriales", () => {
  it("sums cantidad * precio_unitario and rounds the result", () => {
    const total = calcularTotalMateriales([
      { cantidad: 2, precio_unitario: 10 },
      { cantidad: 1, precio_unitario: 5.5 },
    ]);

    expect(total).toBe(25.5);
  });

  it("returns 0 for an empty list", () => {
    expect(calcularTotalMateriales([])).toBe(0);
  });

  it("absorbs floating point noise", () => {
    expect(calcularTotalMateriales([{ cantidad: 3, precio_unitario: 0.1 }])).toBe(0.3);
  });
});

describe("calcularTotalServicio", () => {
  it("adds labour to materials and rounds", () => {
    expect(calcularTotalServicio(100, 25.5)).toBe(125.5);
    expect(calcularTotalServicio(0.1, 0.2)).toBe(0.3);
  });
});
