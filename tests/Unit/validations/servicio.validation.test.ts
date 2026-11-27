import { describe, expect, it } from "vitest";

import {
  ServicioMecanicoCreateSchema,
  ServicioMecanicoUpdateSchema,
} from "@/servicio/infrastructure/helpers/validations/servicio.validation";

describe("ServicioMecanicoCreateSchema", () => {
  it("accepts the minimal payload and defaults money/time to zero", () => {
    const result = ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1 });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.mano_obra).toBe(0);
      expect(result.data.tiempo_trabajo).toBe(0);
    }
  });

  it("coerces numeric strings for money and time", () => {
    const result = ServicioMecanicoCreateSchema.safeParse({
      id_vehiculo: 1,
      mano_obra: "1500.5",
      tiempo_trabajo: "90",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.mano_obra).toBe(1500.5);
      expect(result.data.tiempo_trabajo).toBe(90);
    }
  });

  it("rejects a negative labour cost or negative time", () => {
    expect(ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, mano_obra: -1 }).success).toBe(false);
    expect(ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, tiempo_trabajo: -5 }).success).toBe(false);
  });

  it("accepts fractional hours for tiempo_trabajo, up to two decimals", () => {
    expect(ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, tiempo_trabajo: 1.5 }).success).toBe(true);
    expect(ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, tiempo_trabajo: 0.5 }).success).toBe(true);
    expect(ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, tiempo_trabajo: "2.25" }).success).toBe(true);
  });

  it("still rejects more than two decimals for tiempo_trabajo", () => {
    expect(ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, tiempo_trabajo: 1.234 }).success).toBe(false);
  });

  it("requires the vehicle id", () => {
    expect(ServicioMecanicoCreateSchema.safeParse({}).success).toBe(false);
    expect(ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: -1 }).success).toBe(false);
  });

  describe("fecha (optional)", () => {
    it("accepts a real date and rejects an impossible one", () => {
      expect(ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, fecha: "2026-03-01" }).success).toBe(true);
      expect(ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, fecha: "2026-02-30" }).success).toBe(false);
    });

    it("normalises a Date to YYYY-MM-DD", () => {
      const result = ServicioMecanicoCreateSchema.safeParse({
        id_vehiculo: 1,
        fecha: new Date("2026-03-01T09:00:00Z"),
      });

      expect(result.success && result.data.fecha).toBe("2026-03-01");
    });
  });

  it("rejects a description over 500 characters", () => {
    expect(ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, descripcion: "x".repeat(501) }).success).toBe(false);
  });

  it("is strict and rejects an unknown key", () => {
    expect(ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, total: 10 }).success).toBe(false);
  });

  describe("id_cita (optional)", () => {
    it("accepts a positive integer, coercing a numeric string", () => {
      const result = ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, id_cita: 5 });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.id_cita).toBe(5);
      }

      expect(ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, id_cita: "7" }).success).toBe(true);
    });

    it("accepts an explicit null so an order can be created unlinked", () => {
      const result = ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, id_cita: null });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.id_cita).toBeNull();
      }
    });

    it("accepts an omitted or blank key", () => {
      expect(ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1 }).success).toBe(true);
      expect(ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, id_cita: "  " }).success).toBe(true);
    });

    it("rejects zero, negatives, fractions and non-numeric text", () => {
      expect(ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, id_cita: 0 }).success).toBe(false);
      expect(ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, id_cita: -1 }).success).toBe(false);
      expect(ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, id_cita: 1.5 }).success).toBe(false);
      expect(ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, id_cita: "abc" }).success).toBe(false);
    });
  });
});

describe("ServicioMecanicoUpdateSchema", () => {
  it("accepts an empty partial payload and single-field changes", () => {
    expect(ServicioMecanicoUpdateSchema.safeParse({}).success).toBe(true);
    expect(ServicioMecanicoUpdateSchema.safeParse({ mano_obra: 250 }).success).toBe(true);
  });

  it("accepts an explicit id_cita null to unlink the order from its visit", () => {
    expect(ServicioMecanicoUpdateSchema.safeParse({ id_cita: null }).success).toBe(true);
    expect(ServicioMecanicoUpdateSchema.safeParse({ id_cita: 3 }).success).toBe(true);
  });

  it("rejects concluido_at and concluido_por: the closure is a dedicated state transition", () => {
    // `partial()` must keep the `.strict()` of the create schema, otherwise the
    // update route would silently accept closure fields it must never write.
    expect(
      ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, concluido_at: "2026-05-02T10:00:00Z" }).success
    ).toBe(false);
    expect(ServicioMecanicoCreateSchema.safeParse({ id_vehiculo: 1, concluido_por: "admin@taller.com" }).success).toBe(
      false
    );
    expect(ServicioMecanicoUpdateSchema.safeParse({ concluido_at: "2026-05-02T10:00:00Z" }).success).toBe(false);
    expect(ServicioMecanicoUpdateSchema.safeParse({ concluido_at: null }).success).toBe(false);
    expect(ServicioMecanicoUpdateSchema.safeParse({ concluido_por: null }).success).toBe(false);
  });
});
