import { describe, expect, it } from "vitest";

import {
  HorarioBloqueadoCreateSchema,
  HorarioBloqueadoUpdateSchema,
} from "@/horario-bloqueado/infrastructure/helpers/validations/horario-bloqueado.validation";

const base = { fecha: "2026-05-01", hora_inicio: "09:00", hora_fin: "10:00" };

describe("HorarioBloqueadoCreateSchema", () => {
  it("accepts a well-formed blocked slot", () => {
    expect(HorarioBloqueadoCreateSchema.safeParse(base).success).toBe(true);
  });

  it("requires a real calendar date", () => {
    expect(HorarioBloqueadoCreateSchema.safeParse({ ...base, fecha: undefined }).success).toBe(false);
    expect(HorarioBloqueadoCreateSchema.safeParse({ ...base, fecha: "2026-02-30" }).success).toBe(false);
    expect(HorarioBloqueadoCreateSchema.safeParse({ ...base, fecha: "01-05-2026" }).success).toBe(false);
  });

  it("truncates a full ISO timestamp to the date part", () => {
    const result = HorarioBloqueadoCreateSchema.safeParse({ ...base, fecha: "2026-05-01T08:00:00Z" });

    expect(result.success && result.data.fecha).toBe("2026-05-01");
  });

  it("enforces the HH:mm format on both bounds", () => {
    expect(HorarioBloqueadoCreateSchema.safeParse({ ...base, hora_inicio: "9:00" }).success).toBe(false);
    expect(HorarioBloqueadoCreateSchema.safeParse({ ...base, hora_inicio: "24:00" }).success).toBe(false);
    expect(HorarioBloqueadoCreateSchema.safeParse({ ...base, hora_fin: "10:70" }).success).toBe(false);
    expect(HorarioBloqueadoCreateSchema.safeParse({ ...base, hora_fin: undefined }).success).toBe(false);
  });

  it("caps the reason at 255 characters but allows null", () => {
    expect(HorarioBloqueadoCreateSchema.safeParse({ ...base, motivo: "x".repeat(255) }).success).toBe(true);
    expect(HorarioBloqueadoCreateSchema.safeParse({ ...base, motivo: "x".repeat(256) }).success).toBe(false);
    expect(HorarioBloqueadoCreateSchema.safeParse({ ...base, motivo: null }).success).toBe(true);
  });

  it("does NOT validate the ordering of the bounds: that is a service-level rule", () => {
    // Documents the contract: schema only guards the format, the service guards
    // that hora_fin comes after hora_inicio over the merged range.
    expect(HorarioBloqueadoCreateSchema.safeParse({ ...base, hora_inicio: "12:00", hora_fin: "09:00" }).success).toBe(
      true
    );
  });

  it("is strict and rejects an unknown key", () => {
    expect(HorarioBloqueadoCreateSchema.safeParse({ ...base, id: 1 }).success).toBe(false);
  });
});

describe("HorarioBloqueadoUpdateSchema", () => {
  it("accepts an empty partial payload and a partial motivo change", () => {
    expect(HorarioBloqueadoUpdateSchema.safeParse({}).success).toBe(true);
    expect(HorarioBloqueadoUpdateSchema.safeParse({ motivo: "Feriado" }).success).toBe(true);
  });
});

describe("HorarioBloqueadoCreateSchema (tipo y recordatorio)", () => {
  it("defaults to a GENERAL block 15 minutes before the end", () => {
    const result = HorarioBloqueadoCreateSchema.safeParse(base);

    expect(result.success && result.data.tipo).toBe("GENERAL");
    expect(result.success && result.data.recordatorio_minutos).toBe(15);
  });

  it("accepts an abastecimiento block with a custom window", () => {
    const result = HorarioBloqueadoCreateSchema.safeParse({
      ...base,
      tipo: "ABASTECIMIENTO",
      recordatorio_minutos: 30,
    });

    expect(result.success && result.data.tipo).toBe("ABASTECIMIENTO");
    expect(result.success && result.data.recordatorio_minutos).toBe(30);
  });

  it("rejects an unknown kind of block", () => {
    expect(HorarioBloqueadoCreateSchema.safeParse({ ...base, tipo: "COMPRA" }).success).toBe(false);
  });

  it.each([4, 0, -5, 121])("rejects a warning window of %s minutes", (minutos) => {
    expect(
      HorarioBloqueadoCreateSchema.safeParse({ ...base, recordatorio_minutos: minutos }).success
    ).toBe(false);
  });

  it.each([5, 120])("accepts the boundary value %s", (minutos) => {
    expect(
      HorarioBloqueadoCreateSchema.safeParse({ ...base, recordatorio_minutos: minutos }).success
    ).toBe(true);
  });

  it("accepts the numeric string an HTML form sends", () => {
    const result = HorarioBloqueadoCreateSchema.safeParse({
      ...base,
      recordatorio_minutos: "20",
    });

    expect(result.success && result.data.recordatorio_minutos).toBe(20);
  });

  it("does not apply the defaults on a partial update", () => {
    const result = HorarioBloqueadoUpdateSchema.safeParse({});

    expect(result.success && result.data.tipo).toBeUndefined();
    expect(result.success && result.data.recordatorio_minutos).toBeUndefined();
  });
});
