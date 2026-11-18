import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { ApiError, ERROR_CODES } from "@/lib/errors/api-error";
import { handleApiError } from "@/lib/errors/error-handler";

/** Reads the canonical error envelope from a Response. */
async function readBody(response: Response) {
  return (await response.json()) as {
    success: boolean;
    error: { code: string; message: string; details: string[] };
  };
}

/** Reproduces a PostgREST driver error as a structural match. */
function postgrestError(code: string, message = "db failure") {
  return { code, message, details: "", hint: "" };
}

describe("handleApiError", () => {
  beforeEach(() => {
    // Expected failures are logged server side; keep the test output clean.
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("ApiError mapping", () => {
    it("uses the error's own status and payload", async () => {
      const response = handleApiError(ApiError.notFound("Cita no encontrada", ["id 9"]));

      expect(response.status).toBe(404);
      const body = await readBody(response);
      expect(body).toEqual({
        success: false,
        error: {
          code: ERROR_CODES.NOT_FOUND,
          message: "Cita no encontrada",
          details: ["id 9"],
        },
      });
    });

    it("maps HORARIO_OCUPADO to a 409 wire error", async () => {
      const response = handleApiError(ApiError.horarioOcupado());
      const body = await readBody(response);

      expect(response.status).toBe(409);
      expect(body.error.code).toBe(ERROR_CODES.HORARIO_OCUPADO);
    });
  });

  describe("ZodError mapping", () => {
    it("translates a ZodError into a 400 VALIDATION_ERROR with one detail per issue", async () => {
      const schema = z.object({ nombre: z.string() }).strict();
      const result = schema.safeParse({ nombre: 123 });
      expect(result.success).toBe(false);

      const response = handleApiError(result.success ? new Error("unreachable") : result.error);
      const body = await readBody(response);

      expect(response.status).toBe(400);
      expect(body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
      expect(body.error.details[0]).toContain("nombre");
    });

    it("replaces Zod's English text for unknown keys with a Spanish message", async () => {
      const schema = z.object({ nombre: z.string() }).strict();
      const result = schema.safeParse({ nombre: "ok", id: 1, created_at: "x" });

      const response = handleApiError(result.success ? new Error("unreachable") : result.error);
      const body = await readBody(response);

      expect(response.status).toBe(400);
      expect(body.error.details[0]).toBe("Campos no permitidos: id, created_at");
    });
  });

  describe("SyntaxError mapping", () => {
    it("turns a malformed JSON body SyntaxError into a 400, not a 500", async () => {
      const response = handleApiError(new SyntaxError("Unexpected token < in JSON"));
      const body = await readBody(response);

      expect(response.status).toBe(400);
      expect(body.error.code).toBe(ERROR_CODES.BAD_REQUEST);
      expect(body.error.message).toBe("El cuerpo de la petición no es un JSON válido");
    });
  });

  describe("PostgREST error mapping", () => {
    const cases: Array<[string, number, string]> = [
      ["23505", 409, ERROR_CODES.CONFLICT],
      ["23503", 409, ERROR_CODES.CONFLICT],
      ["22P02", 400, ERROR_CODES.INVALID_FORMAT],
      ["42501", 403, ERROR_CODES.FORBIDDEN],
      ["PGRST116", 404, ERROR_CODES.NOT_FOUND],
      ["PGRST301", 403, ERROR_CODES.FORBIDDEN],
    ];

    it.each(cases)("maps Postgres code %s -> %i %s", async (code, status, errorCode) => {
      const response = handleApiError(postgrestError(code));
      const body = await readBody(response);

      expect(response.status).toBe(status);
      expect(body.error.code).toBe(errorCode);
    });

    it("answers an opaque 500 for an unmapped PostgREST code", async () => {
      const response = handleApiError(postgrestError("XX000"));
      const body = await readBody(response);

      expect(response.status).toBe(500);
      expect(body.error.code).toBe(ERROR_CODES.INTERNAL_ERROR);
    });
  });

  describe("unknown throwables never leak internals", () => {
    it("reduces an unexpected Error to a generic 500 without its message", async () => {
      const secret = "postgres://user:pass@internal-host:5432/db";
      const response = handleApiError(new Error(secret));
      const body = await readBody(response);

      expect(response.status).toBe(500);
      expect(body.error.code).toBe(ERROR_CODES.INTERNAL_ERROR);
      expect(body.error.message).toBe("Error interno del servidor");
      expect(JSON.stringify(body)).not.toContain("postgres://");
      expect(JSON.stringify(body)).not.toContain("internal-host");
    });

    it("handles a thrown string and a thrown null the same opaque way", async () => {
      for (const thrown of ["raw string leak", null, undefined, 42]) {
        const response = handleApiError(thrown);
        expect(response.status).toBe(500);
        const body = await readBody(response);
        expect(body.error.message).toBe("Error interno del servidor");
        expect(JSON.stringify(body)).not.toContain("raw string leak");
      }
    });
  });
});
