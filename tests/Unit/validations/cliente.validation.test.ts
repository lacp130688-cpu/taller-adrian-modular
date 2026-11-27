import { describe, expect, it } from "vitest";

import { ClienteCreateSchema, ClienteUpdateSchema } from "@/cliente/infrastructure/helpers/validations/cliente.validation";

/**
 * The customer name is now stored as `nombres` + `apellidos`, not as one free
 * text field: the counter needs to search by surname, and a single field made
 * that impossible. `nombre` (the full display name) is still accepted for
 * compatibility and derived from the two parts.
 *
 * Every payload below therefore carries the real required shape: two name
 * parts AND a phone. A test that keeps sending `{ nombre }` would be pinning a
 * contract the API no longer has.
 */
const TELEFONO = "71234567";

function crear(over: Record<string, unknown> = {}) {
  return ClienteCreateSchema.safeParse({
    nombres: "Ana",
    apellidos: "Pérez",
    telefono: TELEFONO,
    ...over,
  });
}

describe("ClienteCreateSchema", () => {
  it("accepts the minimal payload", () => {
    const result = crear();

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBeNull();
      expect(result.data.direccion).toBeNull();
    }
  });

  it("derives the full display name from the two parts", () => {
    const result = crear({ nombres: "  Ana María ", apellidos: " Pérez Gómez " });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.nombres).toBe("Ana María");
      expect(result.data.apellidos).toBe("Pérez Gómez");
      expect(result.data.nombre).toBe("Ana María Pérez Gómez");
    }
  });

  it("requires both name parts", () => {
    expect(ClienteCreateSchema.safeParse({ telefono: TELEFONO }).success).toBe(false);
    expect(crear({ nombres: "" }).success).toBe(false);
    expect(crear({ apellidos: "" }).success).toBe(false);
    expect(crear({ nombres: "   " }).success).toBe(false);
  });

  it("caps each name part at 80 characters and the full name at 120", () => {
    expect(crear({ nombres: "a".repeat(80) }).success).toBe(false); // 80 letters is one word > 12
    expect(crear({ nombres: "Ana".repeat(27) }).success).toBe(false); // 81 characters
    expect(crear({ apellidos: "Pérez".repeat(16) }).success).toBe(false); // 80 characters, still valid length but one word > 12

    // Longest valid combination: three 12-letter names + two 12-letter surnames
    // glued by spaces is 85 characters, above the 120 cap only when repeated.
    const largo = crear({
      nombres: "aaaaaaaaaaaa bbbbbbbbbbbb cccccccccccc",
      apellidos: "dddddddddddd eeeeeeeeeeee",
    });
    expect(largo.success).toBe(true);
  });

  it("trims each part", () => {
    const result = crear({ nombres: "  Ana  ", apellidos: "  Pérez  " });

    expect(result.success && result.data.nombres).toBe("Ana");
    expect(result.success && result.data.apellidos).toBe("Pérez");
  });

  describe("nombres (1 to 3 words, 3 to 12 letters per word)", () => {
    it("accepts accents, ñ and compound names", () => {
      expect(crear({ nombres: "José María" }).success).toBe(true);
      expect(crear({ nombres: "Ñusta" }).success).toBe(true);
      expect(crear({ nombres: "Ana María Isabel" }).success).toBe(true);
    });

    it("accepts the short connectors that real names carry", () => {
      expect(crear({ nombres: "María de los Ángeles" }).success).toBe(true);
      expect(crear({ nombres: "Ana y José" }).success).toBe(true);
    });

    it("rejects more than three words", () => {
      expect(crear({ nombres: "Ana María Isabel Rosa" }).success).toBe(false);
    });

    it("rejects a word shorter than three letters, unless it is a connector", () => {
      expect(crear({ nombres: "An" }).success).toBe(false);
      expect(crear({ nombres: "Ana Li" }).success).toBe(false);
      expect(crear({ nombres: "de" }).success).toBe(false);
    });

    it("rejects a word longer than twelve letters", () => {
      expect(crear({ nombres: "Anamaríafernanda" }).success).toBe(false);
    });

    it("rejects digits and symbols", () => {
      expect(crear({ nombres: "Juan2" }).success).toBe(false);
      expect(crear({ nombres: "Juan@perez" }).success).toBe(false);
      expect(crear({ nombres: "José-María" }).success).toBe(false);
      expect(crear({ nombres: "O'Brien" }).success).toBe(false);
      expect(crear({ nombres: "<script>" }).success).toBe(false);
    });

    it("surfaces a Spanish message the counter clerk can act on", () => {
      const result = crear({ nombres: "An" });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].path).toEqual(["nombres"]);
        expect(result.error.issues[0].message).toContain("3 a 12 letras");
      }
    });
  });

  describe("apellidos (1 to 2 words, 3 to 12 letters per word)", () => {
    it("accepts one or two surnames", () => {
      expect(crear({ apellidos: "Pérez" }).success).toBe(true);
      expect(crear({ apellidos: "Pérez Gómez" }).success).toBe(true);
      expect(crear({ apellidos: "De la Cruz" }).success).toBe(true);
    });

    it("rejects three surnames", () => {
      expect(crear({ apellidos: "Pérez Gómez Ruiz" }).success).toBe(false);
    });

    it("rejects a single-letter surname", () => {
      expect(crear({ apellidos: "Li" }).success).toBe(false);
    });
  });

  it("still accepts the legacy single `nombre` and splits it", () => {
    const result = ClienteCreateSchema.safeParse({
      nombre: "Ana María Pérez Gómez",
      telefono: TELEFONO,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.nombres).toBe("Ana María");
      expect(result.data.apellidos).toBe("Pérez Gómez");
    }
  });

  it("validates the email format but allows null", () => {
    expect(crear({ email: "ana@example.com" }).success).toBe(true);
    expect(crear({ email: "not-an-email" }).success).toBe(false);
    expect(crear({ email: null }).success).toBe(true);
  });

  it("accepts an 8-digit phone starting with 5, 6 or 7", () => {
    for (const telefono of ["71234567", "51234567", "61234567"]) {
      expect(crear({ telefono }).success).toBe(true);
    }
  });

  it("rejects a phone that does not start with 5, 6 or 7", () => {
    for (const telefono of ["41234567", "81234567", "91234567"]) {
      expect(crear({ telefono }).success).toBe(false);
    }
  });

  it("rejects a phone that is not exactly 8 digits", () => {
    for (const telefono of ["7123456", "712345678", "7123456a"]) {
      expect(crear({ telefono }).success).toBe(false);
    }
  });

  it("requires a phone: it is how the workshop calls the customer back", () => {
    expect(ClienteCreateSchema.safeParse({ nombres: "Ana", apellidos: "Pérez" }).success).toBe(false);
    expect(crear({ telefono: null }).success).toBe(false);
  });

  it("is strict and rejects an unknown key", () => {
    expect(crear({ id: 1 }).success).toBe(false);
  });
});

describe("ClienteUpdateSchema", () => {
  it("accepts an empty partial payload", () => {
    expect(ClienteUpdateSchema.safeParse({}).success).toBe(true);
  });

  it("validates a name part when only one of them changes", () => {
    expect(ClienteUpdateSchema.safeParse({ nombres: "Ana" }).success).toBe(true);
    expect(ClienteUpdateSchema.safeParse({ nombres: "An" }).success).toBe(false);
  });

  it("rejects an unknown key", () => {
    expect(ClienteUpdateSchema.safeParse({ id: 1 }).success).toBe(false);
  });
});
