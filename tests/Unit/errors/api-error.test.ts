import { describe, expect, it } from "vitest";

import {
  ApiError,
  DEFAULT_ERROR_MESSAGES,
  ERROR_CODES,
  isApiError,
} from "@/lib/errors/api-error";

describe("ApiError", () => {
  it("is an Error subclass with a stable name and a working instanceof chain", () => {
    const error = ApiError.badRequest();

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("ApiError");
  });

  it("defaults details to an empty array", () => {
    const error = ApiError.internal();

    expect(error.details).toEqual([]);
  });

  it("exposes the full ERROR_CODES catalogue as a stable frozen map", () => {
    expect(ERROR_CODES).toMatchObject({
      BAD_REQUEST: "BAD_REQUEST",
      VALIDATION_ERROR: "VALIDATION_ERROR",
      UNAUTHORIZED: "UNAUTHORIZED",
      FORBIDDEN: "FORBIDDEN",
      NOT_FOUND: "NOT_FOUND",
      CONFLICT: "CONFLICT",
      DUPLICATE_RECORD: "DUPLICATE_RECORD",
      HORARIO_OCUPADO: "HORARIO_OCUPADO",
      HORARIO_BLOQUEADO: "HORARIO_BLOQUEADO",
      RELATION_ERROR: "RELATION_ERROR",
      INVALID_FORMAT: "INVALID_FORMAT",
      INTERNAL_ERROR: "INTERNAL_ERROR",
      DATABASE_ERROR: "DATABASE_ERROR",
    });
  });

  it("keeps the Spanish end-user default messages", () => {
    expect(DEFAULT_ERROR_MESSAGES.badRequest).toBe("Datos inválidos");
    expect(DEFAULT_ERROR_MESSAGES.unauthorized).toBe("No autenticado");
    expect(DEFAULT_ERROR_MESSAGES.forbidden).toBe("Sin permisos");
    expect(DEFAULT_ERROR_MESSAGES.notFound).toBe("Registro no encontrado");
    expect(DEFAULT_ERROR_MESSAGES.internal).toBe("Error interno del servidor");
    expect(DEFAULT_ERROR_MESSAGES.horarioOcupado).toContain("ocupada");
    expect(DEFAULT_ERROR_MESSAGES.horarioBloqueado).toContain("bloqueado");
  });

  describe("factories map to the expected statusCode + code", () => {
    const cases: Array<[string, ApiError, number, string]> = [
      ["badRequest", ApiError.badRequest(), 400, ERROR_CODES.BAD_REQUEST],
      ["validation", ApiError.validation(), 400, ERROR_CODES.VALIDATION_ERROR],
      ["unauthorized", ApiError.unauthorized(), 401, ERROR_CODES.UNAUTHORIZED],
      ["forbidden", ApiError.forbidden(), 403, ERROR_CODES.FORBIDDEN],
      ["notFound", ApiError.notFound(), 404, ERROR_CODES.NOT_FOUND],
      ["conflict", ApiError.conflict(), 409, ERROR_CODES.CONFLICT],
      ["horarioOcupado", ApiError.horarioOcupado(), 409, ERROR_CODES.HORARIO_OCUPADO],
      ["horarioBloqueado", ApiError.horarioBloqueado(), 409, ERROR_CODES.HORARIO_BLOQUEADO],
      ["internal", ApiError.internal(), 500, ERROR_CODES.INTERNAL_ERROR],
    ];

    it.each(cases)("%s -> %i %s", (_name, error, status, code) => {
      expect(error.statusCode).toBe(status);
      expect(error.code).toBe(code);
    });
  });

  it("applies the Spanish default message for each factory", () => {
    expect(ApiError.badRequest().message).toBe(DEFAULT_ERROR_MESSAGES.badRequest);
    expect(ApiError.validation().message).toBe(DEFAULT_ERROR_MESSAGES.validation);
    expect(ApiError.unauthorized().message).toBe(DEFAULT_ERROR_MESSAGES.unauthorized);
    expect(ApiError.forbidden().message).toBe(DEFAULT_ERROR_MESSAGES.forbidden);
    expect(ApiError.notFound().message).toBe(DEFAULT_ERROR_MESSAGES.notFound);
    expect(ApiError.conflict().message).toBe(DEFAULT_ERROR_MESSAGES.conflict);
    expect(ApiError.horarioOcupado().message).toBe(DEFAULT_ERROR_MESSAGES.horarioOcupado);
    expect(ApiError.horarioBloqueado().message).toBe(DEFAULT_ERROR_MESSAGES.horarioBloqueado);
    expect(ApiError.internal().message).toBe(DEFAULT_ERROR_MESSAGES.internal);
  });

  it("accepts a custom message and details, preserving both", () => {
    const error = ApiError.horarioOcupado("Franja tomada", ["Cita #7: 2026-01-02 10:00"]);

    expect(error.message).toBe("Franja tomada");
    expect(error.details).toEqual(["Cita #7: 2026-01-02 10:00"]);
  });

  it("serialises to the canonical wire format via toJSON", () => {
    const error = ApiError.notFound("Cita no encontrada", ["No existe una cita con el id 42."]);

    expect(error.toJSON()).toEqual({
      success: false,
      error: {
        code: ERROR_CODES.NOT_FOUND,
        message: "Cita no encontrada",
        details: ["No existe una cita con el id 42."],
      },
    });
  });

  it("is recognised by isApiError and nothing else is", () => {
    expect(isApiError(ApiError.forbidden())).toBe(true);
    expect(isApiError(new Error("plain"))).toBe(false);
    expect(isApiError(null)).toBe(false);
    expect(isApiError(undefined)).toBe(false);
    expect(isApiError("boom")).toBe(false);
    expect(isApiError({ success: false, error: {} })).toBe(false);
  });
});
