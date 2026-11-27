import { describe, expect, it } from "vitest";

import { ClienteCreateSchema, ClienteUpdateSchema } from "@/cliente/infrastructure/helpers/validations/cliente.validation";

/**
 * `rango` is a closed set stored in `cliente.rango`.
 *
 * The important guarantee is the difference between "not sent" and "sent as
 * null": a partial update that does not mention the rank must NOT clear it,
 * while an explicit null is the admin removing the classification.
 */

const base = {
  nombres: "Ana",
  apellidos: "Perez",
  telefono: "71234567",
};

describe("ClienteCreateSchema.rango", () => {
  it("defaults to null when the caller does not send a rank", () => {
    const data = ClienteCreateSchema.parse(base);

    expect(data.rango).toBeNull();
  });

  it.each(["RECURRENTE", "RECOMENDADO", "CONOCIO"])("accepts %s", (rango) => {
    const data = ClienteCreateSchema.parse({ ...base, rango });

    expect(data.rango).toBe(rango);
  });

  it("accepts an explicit null", () => {
    const data = ClienteCreateSchema.parse({ ...base, rango: null });

    expect(data.rango).toBeNull();
  });

  it("rejects a rank outside the closed set", () => {
    expect(() => ClienteCreateSchema.parse({ ...base, rango: "OTRO" })).toThrow(/RECURRENTE, RECOMENDADO o CONOCIO/);
  });

  it("rejects lowercase, because the column stores canonical codes", () => {
    expect(() => ClienteCreateSchema.parse({ ...base, rango: "recurrente" })).toThrow();
  });
});

describe("ClienteUpdateSchema.rango", () => {
  it("omits the key entirely when the update does not mention the rank", () => {
    const data = ClienteUpdateSchema.parse({ telefono: "71234567" });

    expect("rango" in data).toBe(false);
  });

  it("passes a valid rank through", () => {
    const data = ClienteUpdateSchema.parse({ rango: "CONOCIO" });

    expect(data.rango).toBe("CONOCIO");
  });

  it("passes an explicit null through, so the admin can unclassify", () => {
    const data = ClienteUpdateSchema.parse({ rango: null });

    expect(data.rango).toBeNull();
  });

  it("rejects an invalid rank", () => {
    expect(() => ClienteUpdateSchema.parse({ rango: "VIP" })).toThrow(/RECURRENTE, RECOMENDADO o CONOCIO/);
  });
});
