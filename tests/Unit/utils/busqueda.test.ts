import { describe, expect, it } from "vitest";

import { BUSQUEDA_MAX_CARACTERES, escapeLike, normalizarTerminoBusqueda } from "@/lib/repositories/shared";

describe("normalizarTerminoBusqueda", () => {
  it("returns null for null, undefined and blank input", () => {
    expect(normalizarTerminoBusqueda(null)).toBeNull();
    expect(normalizarTerminoBusqueda(undefined)).toBeNull();
    expect(normalizarTerminoBusqueda("")).toBeNull();
    expect(normalizarTerminoBusqueda("   ")).toBeNull();
    expect(normalizarTerminoBusqueda("\t\n")).toBeNull();
  });

  it("trims the term", () => {
    expect(normalizarTerminoBusqueda("  juan  ")).toBe("juan");
  });

  it("caps the term so no caller can send an unbounded pattern", () => {
    const largo = "a".repeat(BUSQUEDA_MAX_CARACTERES + 50);

    expect(normalizarTerminoBusqueda(largo)).toHaveLength(BUSQUEDA_MAX_CARACTERES);
  });

  it("keeps a normal term untouched", () => {
    expect(normalizarTerminoBusqueda("Juan Perez")).toBe("Juan Perez");
  });
});

describe("escapeLike", () => {
  it("escapes the LIKE wildcards so they match literally", () => {
    // Without this, an admin typing "%" would match every row in the table.
    expect(escapeLike("%")).toBe("\\%");
    expect(escapeLike("_")).toBe("\\_");
    expect(escapeLike("a%b_c")).toBe("a\\%b\\_c");
  });

  it("escapes a backslash so the pattern stays well formed", () => {
    expect(escapeLike("a\\b")).toBe("a\\\\b");
  });

  it("leaves ordinary text alone", () => {
    expect(escapeLike("Juan Perez")).toBe("Juan Perez");
    expect(escapeLike("ABC123")).toBe("ABC123");
  });
});
