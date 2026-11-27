import { describe, expect, it } from "vitest";

import {
  MovimientoInventarioCreateSchema,
  MovimientoInventarioUpdateSchema,
} from "@/inventario/infrastructure/helpers/validations/inventario.validation";
import { TIPOS_MOVIMIENTO } from "@/types/api";

const TIPO = TIPOS_MOVIMIENTO[0];

describe("MovimientoInventarioCreateSchema", () => {
  it("accepts a well-formed movement", () => {
    const result = MovimientoInventarioCreateSchema.safeParse({ id_repuesto: 1, tipo: TIPO, cantidad: 5 });

    expect(result.success).toBe(true);
  });

  it("requires a positive part id and a positive integer quantity", () => {
    expect(MovimientoInventarioCreateSchema.safeParse({ tipo: TIPO, cantidad: 5 }).success).toBe(false);
    expect(MovimientoInventarioCreateSchema.safeParse({ id_repuesto: 0, tipo: TIPO, cantidad: 5 }).success).toBe(false);
    expect(MovimientoInventarioCreateSchema.safeParse({ id_repuesto: 1, tipo: TIPO, cantidad: 0 }).success).toBe(false);
    expect(MovimientoInventarioCreateSchema.safeParse({ id_repuesto: 1, tipo: TIPO, cantidad: -3 }).success).toBe(
      false
    );
    expect(MovimientoInventarioCreateSchema.safeParse({ id_repuesto: 1, tipo: TIPO, cantidad: 2.5 }).success).toBe(
      false
    );
  });

  it("rejects a movement type outside the closed set", () => {
    expect(MovimientoInventarioCreateSchema.safeParse({ id_repuesto: 1, tipo: "AJUSTE", cantidad: 1 }).success).toBe(
      false
    );
  });

  it("coerces strings to numeric quantities and part ids", () => {
    const result = MovimientoInventarioCreateSchema.safeParse({ id_repuesto: "4", tipo: TIPO, cantidad: "9" });

    expect(result.success && result.data.id_repuesto).toBe(4);
    expect(result.success && result.data.cantidad).toBe(9);
  });

  describe("fecha (optional)", () => {
    it("normalises an epoch number to an ISO 8601 string", () => {
      const result = MovimientoInventarioCreateSchema.safeParse({
        id_repuesto: 1,
        tipo: TIPO,
        cantidad: 1,
        fecha: 1_700_000_000_000,
      });

      expect(result.success && result.data.fecha).toBe(new Date(1_700_000_000_000).toISOString());
    });

    it("treats an empty string as 'let the database stamp now()'", () => {
      const result = MovimientoInventarioCreateSchema.safeParse({
        id_repuesto: 1,
        tipo: TIPO,
        cantidad: 1,
        fecha: "  ",
      });

      expect(result.success && result.data.fecha).toBeUndefined();
    });

    it("rejects a non-parseable date string", () => {
      expect(
        MovimientoInventarioCreateSchema.safeParse({ id_repuesto: 1, tipo: TIPO, cantidad: 1, fecha: "ayer" }).success
      ).toBe(false);
    });

    it("does not accept a Date object (JSON bodies cannot carry one)", () => {
      expect(
        MovimientoInventarioCreateSchema.safeParse({
          id_repuesto: 1,
          tipo: TIPO,
          cantidad: 1,
          fecha: new Date(),
        }).success
      ).toBe(false);
    });
  });

  it("is strict and rejects an unknown key", () => {
    expect(
      MovimientoInventarioCreateSchema.safeParse({ id_repuesto: 1, tipo: TIPO, cantidad: 1, id: 1 }).success
    ).toBe(false);
  });
});

describe("MovimientoInventarioUpdateSchema", () => {
  it("exists for symmetry but is not wired to a route (partial of Create)", () => {
    expect(MovimientoInventarioUpdateSchema.safeParse({}).success).toBe(true);
  });
});
