import { describe, expect, it } from "vitest";

describe("smoke", () => {
  it("vitest arranca y los aliases funcionan", async () => {
    const { ApiError } = await import("@/lib/errors/api-error");
    expect(ApiError.unauthorized().statusCode).toBe(401);
  });
});