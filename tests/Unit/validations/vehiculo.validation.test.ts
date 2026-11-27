import { describe, expect, it } from "vitest";

import { COLORES_VEHICULO, VehiculoCreateSchema, VehiculoUpdateSchema } from "@/vehiculo/infrastructure/helpers/validations/vehiculo.validation";

const base = { id_cliente: 1, placa: "5318ERI", color: "Gris" };

describe("VehiculoCreateSchema", () => {
  it("accepts a minimal valid vehicle", () => {
    expect(VehiculoCreateSchema.safeParse(base).success).toBe(true);
  });

  it("requires a non-empty plate", () => {
    expect(VehiculoCreateSchema.safeParse({ ...base, placa: undefined }).success).toBe(false);
    expect(VehiculoCreateSchema.safeParse({ ...base, placa: "" }).success).toBe(false);
  });

  describe("marca (suggestion list, canonicalised)", () => {
    it("folds a known make typed in any casing onto its canonical entry", () => {
      const parsed = VehiculoCreateSchema.parse({ ...base, marca: "suzuki" });

      expect(parsed.marca).toBe("Suzuki");
    });

    it("keeps a make that is not in the list exactly as sent (Otra marca)", () => {
      const parsed = VehiculoCreateSchema.parse({ ...base, marca: "  Zeekr " });

      expect(parsed.marca).toBe("Zeekr");
    });

    it("still accepts null and undefined, because marca is optional", () => {
      expect(VehiculoCreateSchema.parse({ ...base, marca: null }).marca).toBeNull();
      expect(VehiculoCreateSchema.parse(base).marca).toBeUndefined();
    });

    it("rejects an over-long make", () => {
      expect(VehiculoCreateSchema.safeParse({ ...base, marca: "x".repeat(81) }).success).toBe(false);
    });
  });

  describe("placa (format)", () => {
    // Bolivian plate as the workshop writes it: up to four digits glued to
    // three letters. Every placa in production is stored that way.
    it("accepts up to 4 digits followed by 3 letters", () => {
      expect(VehiculoCreateSchema.safeParse({ ...base, placa: "1234ABC" }).success).toBe(true);
      expect(VehiculoCreateSchema.safeParse({ ...base, placa: "123ABC" }).success).toBe(true);
      expect(VehiculoCreateSchema.safeParse({ ...base, placa: "1ABC" }).success).toBe(true);
      expect(VehiculoCreateSchema.safeParse({ ...base, placa: "5318ERI" }).success).toBe(true);
    });

    it("normalizes the plate to upper case", () => {
      const result = VehiculoCreateSchema.safeParse({ ...base, placa: "1234abc" });

      expect(result.success && result.data.placa).toBe("1234ABC");
    });

    it("trims surrounding whitespace before validating", () => {
      const result = VehiculoCreateSchema.safeParse({ ...base, placa: "  1234ABC  " });

      expect(result.success && result.data.placa).toBe("1234ABC");
    });

    it("rejects a plate with a dash", () => {
      expect(VehiculoCreateSchema.safeParse({ ...base, placa: "1234-ABC" }).success).toBe(false);
      expect(VehiculoCreateSchema.safeParse({ ...base, placa: "ABC123" }).success).toBe(false);
    });

    it("rejects more than 4 digits", () => {
      expect(VehiculoCreateSchema.safeParse({ ...base, placa: "12345ABC" }).success).toBe(false);
    });

    it("rejects fewer than 3 letters or letters in the numeric part", () => {
      expect(VehiculoCreateSchema.safeParse({ ...base, placa: "1234AB" }).success).toBe(false);
      expect(VehiculoCreateSchema.safeParse({ ...base, placa: "1234ABCD" }).success).toBe(false);
      expect(VehiculoCreateSchema.safeParse({ ...base, placa: "ABCDABC" }).success).toBe(false);
    });
  });

  it("requires a positive owner id", () => {
    expect(VehiculoCreateSchema.safeParse({ ...base, id_cliente: 0 }).success).toBe(false);
    expect(VehiculoCreateSchema.safeParse({ ...base, id_cliente: -1 }).success).toBe(false);
  });

  describe("anio (optional)", () => {
    it("coerces a numeric string to an integer year", () => {
      const result = VehiculoCreateSchema.safeParse({ ...base, anio: "2015" });

      expect(result.success && result.data.anio).toBe(2015);
    });

    it("rejects years outside [1900, 2100] and non-integers", () => {
      expect(VehiculoCreateSchema.safeParse({ ...base, anio: 1899 }).success).toBe(false);
      expect(VehiculoCreateSchema.safeParse({ ...base, anio: 2101 }).success).toBe(false);
      expect(VehiculoCreateSchema.safeParse({ ...base, anio: 2015.5 }).success).toBe(false);
      expect(VehiculoCreateSchema.safeParse({ ...base, anio: 1900 }).success).toBe(true);
      expect(VehiculoCreateSchema.safeParse({ ...base, anio: 2100 }).success).toBe(true);
    });

    it("treats an empty string or null as 'not provided'", () => {
      const empty = VehiculoCreateSchema.safeParse({ ...base, anio: "" });
      const nil = VehiculoCreateSchema.safeParse({ ...base, anio: null });

      expect(empty.success && empty.data.anio).toBeUndefined();
      expect(nil.success && nil.data.anio).toBeUndefined();
    });
  });

  describe("color (required, closed catalog)", () => {
    it("rejects undefined, empty and null color", () => {
      expect(VehiculoCreateSchema.safeParse({ ...base, color: undefined }).success).toBe(false);
      expect(VehiculoCreateSchema.safeParse({ ...base, color: "" }).success).toBe(false);
      expect(VehiculoCreateSchema.safeParse({ ...base, color: null }).success).toBe(false);
    });

    it("rejects junk that the old free-text length rule used to accept", () => {
      expect(VehiculoCreateSchema.safeParse({ ...base, color: "safafafa" }).success).toBe(false);
      expect(VehiculoCreateSchema.safeParse({ ...base, color: "ab" }).success).toBe(false);
      expect(VehiculoCreateSchema.safeParse({ ...base, color: "x".repeat(20) }).success).toBe(false);
    });

    it("rejects a catalog color written with the wrong casing", () => {
      // Production held a lowercase "rojo"; exact match is the whole point.
      expect(VehiculoCreateSchema.safeParse({ ...base, color: "rojo" }).success).toBe(false);
    });

    it("accepts every catalog color, ignoring surrounding whitespace", () => {
      for (const color of COLORES_VEHICULO) {
        expect(VehiculoCreateSchema.safeParse({ ...base, color }).success).toBe(true);
        expect(VehiculoCreateSchema.safeParse({ ...base, color: `  ${color}  ` }).success).toBe(true);
      }
    });
  });

  it("is strict and rejects an unknown key", () => {
    expect(VehiculoCreateSchema.safeParse({ ...base, id: 1 }).success).toBe(false);
  });
});

describe("VehiculoUpdateSchema", () => {
  it("accepts an empty partial payload", () => {
    expect(VehiculoUpdateSchema.safeParse({}).success).toBe(true);
  });

  it("keeps color optional on a partial update", () => {
    expect(VehiculoUpdateSchema.safeParse({ placa: "1234ABC" }).success).toBe(true);
  });
});
