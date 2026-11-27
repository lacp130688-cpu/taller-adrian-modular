import { describe, expect, it } from "vitest";

import {
  CitaMecanicaCreateSchema,
  CitaMecanicaUpdateSchema,
} from "@/cita/infrastructure/helpers/validations/cita.validation";

/** Minimal valid create payload. */
const base = { id_vehiculo: 1, fecha: "2026-05-01", hora: "10:00" };

describe("CitaMecanicaCreateSchema", () => {
  it("accepts a minimal payload and defaults the state to PROGRAMADA", () => {
    const result = CitaMecanicaCreateSchema.safeParse(base);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.estado).toBe("PROGRAMADA");
      expect(result.data.duracion_minutos).toBeUndefined();
    }
  });

  it("coerces a numeric-string vehicle id coming from a form/query source", () => {
    const result = CitaMecanicaCreateSchema.safeParse({ ...base, id_vehiculo: "7" });

    expect(result.success && result.data.id_vehiculo).toBe(7);
  });

  it("requires a vehicle id and rejects zero/negative", () => {
    expect(CitaMecanicaCreateSchema.safeParse({ ...base, id_vehiculo: undefined }).success).toBe(false);
    expect(CitaMecanicaCreateSchema.safeParse({ ...base, id_vehiculo: 0 }).success).toBe(false);
    expect(CitaMecanicaCreateSchema.safeParse({ ...base, id_vehiculo: -2 }).success).toBe(false);
  });

  describe("fecha", () => {
    it("requires a real calendar date in YYYY-MM-DD", () => {
      expect(CitaMecanicaCreateSchema.safeParse({ ...base, fecha: undefined }).success).toBe(false);
      expect(CitaMecanicaCreateSchema.safeParse({ ...base, fecha: "" }).success).toBe(false);
      expect(CitaMecanicaCreateSchema.safeParse({ ...base, fecha: "2026-2-1" }).success).toBe(false);
      expect(CitaMecanicaCreateSchema.safeParse({ ...base, fecha: "2026-02-31" }).success).toBe(false);
    });

    it("accepts a Date and truncates a full ISO timestamp to the date part", () => {
      const fromDate = CitaMecanicaCreateSchema.safeParse({ ...base, fecha: new Date("2026-05-01T15:00:00Z") });
      const fromTimestamp = CitaMecanicaCreateSchema.safeParse({ ...base, fecha: "2026-05-01T15:00:00Z" });

      expect(fromDate.success && fromDate.data.fecha).toBe("2026-05-01");
      expect(fromTimestamp.success && fromTimestamp.data.fecha).toBe("2026-05-01");
    });
  });

  describe("hora", () => {
    it("accepts valid 24-hour times and rejects out-of-range ones", () => {
      expect(CitaMecanicaCreateSchema.safeParse({ ...base, hora: "23:59" }).success).toBe(true);
      expect(CitaMecanicaCreateSchema.safeParse({ ...base, hora: "00:00" }).success).toBe(true);
      expect(CitaMecanicaCreateSchema.safeParse({ ...base, hora: "24:00" }).success).toBe(false);
      expect(CitaMecanicaCreateSchema.safeParse({ ...base, hora: "25:00" }).success).toBe(false);
      expect(CitaMecanicaCreateSchema.safeParse({ ...base, hora: "10:5" }).success).toBe(false);
      expect(CitaMecanicaCreateSchema.safeParse({ ...base, hora: "10:70" }).success).toBe(false);
      expect(CitaMecanicaCreateSchema.safeParse({ ...base, hora: undefined }).success).toBe(false);
    });
  });

  describe("duracion_minutos", () => {
    it("is optional but when present must be an integer in [60, 480]", () => {
      expect(CitaMecanicaCreateSchema.safeParse({ ...base, duracion_minutos: 60 }).success).toBe(true);
      expect(CitaMecanicaCreateSchema.safeParse({ ...base, duracion_minutos: 480 }).success).toBe(true);
      expect(CitaMecanicaCreateSchema.safeParse({ ...base, duracion_minutos: 59 }).success).toBe(false);
      expect(CitaMecanicaCreateSchema.safeParse({ ...base, duracion_minutos: 481 }).success).toBe(false);
      expect(CitaMecanicaCreateSchema.safeParse({ ...base, duracion_minutos: 90.5 }).success).toBe(false);
    });
  });

  it("rejects a description longer than 500 characters but allows null", () => {
    expect(CitaMecanicaCreateSchema.safeParse({ ...base, descripcion: "x".repeat(500) }).success).toBe(true);
    expect(CitaMecanicaCreateSchema.safeParse({ ...base, descripcion: "x".repeat(501) }).success).toBe(false);
    expect(CitaMecanicaCreateSchema.safeParse({ ...base, descripcion: null }).success).toBe(true);
  });

  it("only accepts states from the closed set", () => {
    expect(CitaMecanicaCreateSchema.safeParse({ ...base, estado: "ATENDIDA" }).success).toBe(true);
    expect(CitaMecanicaCreateSchema.safeParse({ ...base, estado: "BORRADA" }).success).toBe(false);
  });

  it("is strict: an unknown key such as id is rejected", () => {
    const result = CitaMecanicaCreateSchema.safeParse({ ...base, id: 9 });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.code === "unrecognized_keys")).toBe(true);
    }
  });
});

describe("CitaMecanicaUpdateSchema", () => {
  it("accepts an empty partial payload", () => {
    expect(CitaMecanicaUpdateSchema.safeParse({}).success).toBe(true);
  });

  it("accepts a single-field change", () => {
    expect(CitaMecanicaUpdateSchema.safeParse({ estado: "CANCELADA" }).success).toBe(true);
    expect(CitaMecanicaUpdateSchema.safeParse({ hora: "11:00" }).success).toBe(true);
  });

  it("still rejects an unknown key", () => {
    expect(CitaMecanicaUpdateSchema.safeParse({ id: 1 }).success).toBe(false);
  });
});
