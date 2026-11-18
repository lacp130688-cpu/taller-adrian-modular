import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/errors/api-error";
import { isAdmin, requireAdmin, requireRole } from "@/lib/auth/permissions";
import type { AuthUser } from "@/lib/auth/get-user";

const admin: AuthUser = { userId: "a", email: "a@x.com", role: "ADMIN" };
const cliente: AuthUser = { userId: "c", email: "c@x.com", role: "CLIENTE" };
const sinRol: AuthUser = { userId: "n", email: null, role: null };

function caught(fn: () => void): ApiError {
  try {
    fn();
  } catch (error) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  throw new Error("Expected an ApiError to be thrown");
}

describe("requireRole", () => {
  it("throws 401 when there is no user (not logged in)", () => {
    expect(caught(() => requireRole(null, ["ADMIN"])).statusCode).toBe(401);
  });

  it("throws 403 when the user authenticated but lacks the role", () => {
    expect(caught(() => requireRole(cliente, ["ADMIN"])).statusCode).toBe(403);
  });

  it("throws 403 when the user has no role at all", () => {
    expect(caught(() => requireRole(sinRol, ["ADMIN"])).statusCode).toBe(403);
  });

  it("passes without throwing when the role is allowed", () => {
    expect(() => requireRole(admin, ["ADMIN"])).not.toThrow();
    expect(() => requireRole(cliente, ["CLIENTE", "ADMIN"])).not.toThrow();
  });

  it("narrows the type so a handler can use the user afterwards", () => {
    const maybe: AuthUser | null = cliente;
    requireRole(maybe, ["CLIENTE"]);
    // If narrowing failed this line would not compile under strict mode.
    expect(maybe.userId).toBe("c");
  });
});

describe("requireAdmin", () => {
  it("accepts an admin", () => {
    expect(() => requireAdmin(admin)).not.toThrow();
  });

  it("rejects a non-admin with 403 and an anonymous caller with 401", () => {
    expect(caught(() => requireAdmin(cliente)).statusCode).toBe(403);
    expect(caught(() => requireAdmin(null)).statusCode).toBe(401);
  });
});

describe("isAdmin", () => {
  it("is true only for an ADMIN role", () => {
    expect(isAdmin(admin)).toBe(true);
    expect(isAdmin(cliente)).toBe(false);
    expect(isAdmin(sinRol)).toBe(false);
    expect(isAdmin(null)).toBe(false);
    expect(isAdmin(undefined)).toBe(false);
  });
});
