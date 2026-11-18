import { describe, expect, it } from "vitest";
import { z } from "zod";

import { ApiError } from "@/lib/errors/api-error";
import {
  parseBody,
  parseEnumQuery,
  parseIdParam,
  parseOptionalIdQuery,
  toPaginatedData,
} from "@/app/api/_lib/route-helpers";

/** Captures the thrown ApiError, failing the test if nothing was thrown. */
function thrown(fn: () => unknown): ApiError {
  try {
    fn();
  } catch (error) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  throw new Error("Expected the function to throw an ApiError");
}

describe("parseIdParam", () => {
  it("parses a plain positive integer", () => {
    expect(parseIdParam("42")).toBe(42);
    expect(parseIdParam(" 7 ")).toBe(7);
  });

  it("falls back to the field name in the Spanish message", () => {
    const error = thrown(() => parseIdParam("abc", "id del servicio"));
    expect(error.statusCode).toBe(400);
    expect(error.message).toBe("El id del servicio debe ser un número entero positivo");
    expect(error.details[0]).toContain("abc");
  });

  it("rejects junk that parseInt would silently accept, plus zero and negatives", () => {
    for (const value of ["12abc", "", "   ", "0", "-3", "3.5", "1e3", null, undefined]) {
      const error = thrown(() => parseIdParam(value as string));
      expect(error.statusCode).toBe(400);
    }
  });

  it("describes an empty value explicitly", () => {
    const error = thrown(() => parseIdParam(""));
    expect(error.details[0]).toBe("Valor recibido: vacío.");
  });
});

describe("parseOptionalIdQuery", () => {
  it("returns undefined when the parameter is absent or blank", () => {
    expect(parseOptionalIdQuery(new URLSearchParams(""), "id_cliente")).toBeUndefined();
    expect(parseOptionalIdQuery(new URLSearchParams("id_cliente="), "id_cliente")).toBeUndefined();
    expect(parseOptionalIdQuery(new URLSearchParams("id_cliente=%20"), "id_cliente")).toBeUndefined();
  });

  it("returns the number when present and valid", () => {
    expect(parseOptionalIdQuery(new URLSearchParams("id_cliente=9"), "id_cliente")).toBe(9);
  });

  it("throws a 400 when present but unusable", () => {
    const error = thrown(() =>
      parseOptionalIdQuery(new URLSearchParams("id_cliente=abc"), "id_cliente")
    );
    expect(error.statusCode).toBe(400);
  });
});

describe("parseEnumQuery", () => {
  const schema = z.enum(["PROGRAMADA", "ATENDIDA", "CANCELADA"]);

  it("returns undefined for absent or blank values", () => {
    expect(parseEnumQuery(new URLSearchParams(""), "estado", schema)).toBeUndefined();
    expect(parseEnumQuery(new URLSearchParams("estado="), "estado", schema)).toBeUndefined();
  });

  it("returns the parsed value when inside the closed set", () => {
    expect(parseEnumQuery(new URLSearchParams("estado=ATENDIDA"), "estado", schema)).toBe("ATENDIDA");
  });

  it("rejects a value outside the closed set instead of ignoring the filter", () => {
    const error = thrown(() =>
      parseEnumQuery(new URLSearchParams("estado=BORRADA"), "estado", schema)
    );
    expect(error.statusCode).toBe(400);
    expect(error.message).toBe("El parámetro estado no es válido");
  });
});

describe("parseBody", () => {
  const schema = z.object({ nombre: z.string().min(1) }).strict();

  it("returns the validated payload on success", () => {
    expect(parseBody(schema, { nombre: "Aceite" })).toEqual({ nombre: "Aceite" });
  });

  it("throws a 400 BAD_REQUEST on a malformed payload", () => {
    const error = thrown(() => parseBody(schema, { nombre: "" }));
    expect(error.statusCode).toBe(400);
    expect(error.code).toBe("BAD_REQUEST");
    expect(error.message).toBe("Datos inválidos");
    expect(error.details[0]).toContain("nombre");
  });

  it("reports unknown keys in Spanish", () => {
    const error = thrown(() => parseBody(schema, { nombre: "ok", id: 3 }));
    expect(error.details[0]).toBe("Campo no permitido: id");
  });
});

describe("toPaginatedData", () => {
  it("wraps data with the effective limit/offset metadata", () => {
    const result = toPaginatedData(
      { data: [{ id: 1 }, { id: 2 }], total: 12 },
      { from: 0, to: 49, limit: 50, offset: 0 }
    );

    expect(result).toEqual({
      data: [{ id: 1 }, { id: 2 }],
      meta: { total: 12, limit: 50, offset: 0 },
    });
  });

  it("keeps an empty page and an explicit total of zero", () => {
    const result = toPaginatedData({ data: [], total: 0 }, { from: null, to: null, limit: 0, offset: 0 });

    expect(result.data).toEqual([]);
    expect(result.meta).toEqual({ total: 0, limit: 0, offset: 0 });
  });
});
