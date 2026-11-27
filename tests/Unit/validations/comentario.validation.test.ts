import { describe, expect, it } from "vitest";

import * as comentario from "@/comentario/infrastructure/helpers/validations/comentario.validation";

const { ComentarioCreateSchema } = comentario;

describe("ComentarioCreateSchema", () => {
  it("accepts a well-formed comment", () => {
    const result = ComentarioCreateSchema.safeParse({ calificacion: 5, comentario: "Excelente atención" });

    expect(result.success).toBe(true);
  });

  it("requires an integer rating between 1 and 5", () => {
    expect(ComentarioCreateSchema.safeParse({ comentario: "ok" }).success).toBe(false);
    expect(ComentarioCreateSchema.safeParse({ calificacion: 0, comentario: "ok" }).success).toBe(false);
    expect(ComentarioCreateSchema.safeParse({ calificacion: 6, comentario: "ok" }).success).toBe(false);
    expect(ComentarioCreateSchema.safeParse({ calificacion: 2.5, comentario: "ok" }).success).toBe(false);
    expect(ComentarioCreateSchema.safeParse({ calificacion: 1, comentario: "ok" }).success).toBe(true);
  });

  it("requires a comment between 2 and 1000 characters", () => {
    expect(ComentarioCreateSchema.safeParse({ calificacion: 5, comentario: "" }).success).toBe(false);
    expect(ComentarioCreateSchema.safeParse({ calificacion: 5, comentario: "a" }).success).toBe(false);
    expect(ComentarioCreateSchema.safeParse({ calificacion: 5, comentario: "x".repeat(1000) }).success).toBe(true);
    expect(ComentarioCreateSchema.safeParse({ calificacion: 5, comentario: "x".repeat(1001) }).success).toBe(false);
  });

  it("is strict and rejects an unknown key", () => {
    expect(ComentarioCreateSchema.safeParse({ calificacion: 5, comentario: "ok", id: 1 }).success).toBe(false);
  });
});

describe("comentario validation module surface", () => {
  it("exposes no update schema: a review is immutable in the MVP", () => {
    // Guards the documented decision in comentario.validation.ts: reviews are
    // moderated by deletion, never edited, so no PATCH surface is exported.
    expect("ComentarioUpdateSchema" in comentario).toBe(false);
  });
});
