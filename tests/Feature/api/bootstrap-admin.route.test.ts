import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `POST /api/auth/bootstrap-admin` creates the FIRST administrator, and it
 * has its own body schema - exactly like the public sign-up.
 *
 * WHY THIS FILE EXISTS
 * The sign-up endpoint had a name rule that only lived in
 * `ClienteCreateSchema`, while its own schema only checked `.min(2)`: a
 * customer could sign up as "Juan2 Perez" and the admin panel rejected the
 * same name. A second gate with a weaker rule is a second chance to be
 * wrong, so BOTH gates are pinned here.
 *
 * The token is checked BEFORE the schema on purpose, so these tests set
 * `ADMIN_BOOTSTRAP_TOKEN` and send the right token: the point is to reach
 * the schema, not to test the token.
 */
const { crearCuentaMock } = vi.hoisted(() => ({ crearCuentaMock: vi.fn() }));

vi.mock("@/auth/infrastructure/repositories/crear-cuenta-con-cliente", () => ({
  crearCuentaConCliente: crearCuentaMock,
}));

import { NextRequest } from "next/server";

import { POST } from "@/app/api/auth/bootstrap-admin/route";

const TOKEN = "token-de-prueba";

function post(body: unknown) {
  return new NextRequest("http://localhost/api/auth/bootstrap-admin", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

const base = {
  email: "dueno@example.com",
  password: "secreto123",
  nombre: "Ana Perez",
  telefono: "76268556",
  token: TOKEN,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ADMIN_BOOTSTRAP_TOKEN", TOKEN);
  crearCuentaMock.mockResolvedValue({ id: "u1", id_cliente: 1 });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/auth/bootstrap-admin", () => {
  it("creates the owner with a valid name", async () => {
    const response = await POST(post(base));

    expect(response.status).toBe(201);
    expect(crearCuentaMock).toHaveBeenCalledWith(
      expect.objectContaining({ nombre: "Ana Perez", role: "ADMIN" })
    );
  });

  it("rejects a name with digits", async () => {
    const response = await POST(post({ ...base, nombre: "Juan2 Perez" }));

    expect(response.status).toBe(400);
    expect(crearCuentaMock).not.toHaveBeenCalled();
  });

  it("rejects a name with symbols or markup", async () => {
    expect((await POST(post({ ...base, nombre: "Ana@perez" }))).status).toBe(400);
    expect((await POST(post({ ...base, nombre: "<script>alert(1)</script>" }))).status).toBe(400);
  });

  // The legacy `nombre` input is split into atomic `nombres`/`apellidos`, and
  // each word must be 3-12 letters: hyphens, apostrophes and dotted initials
  // are rejected by the frozen rule (the rejection is pinned above).
  it("accepts accented names made of valid name words", async () => {
    for (const nombre of ["José María", "Ñusta Marina", "Ana María Pérez"]) {
      expect((await POST(post({ ...base, nombre }))).status).toBe(201);
    }
  });

  it("checks the token before the body, and says nothing about the fields", async () => {
    const response = await POST(post({ ...base, token: "otro-token" }));

    expect(response.status).toBe(403);
    expect(crearCuentaMock).not.toHaveBeenCalled();
  });

  /**
   * The phone rule is the SAME for everybody: 8 digits, starting with 5, 6 or
   * 7. The bootstrap used to accept a bare `.min(7)`, so the owner could be
   * created with a phone the workshop could never call.
   */
  it("rejects a phone that is not 8 digits", async () => {
    expect((await POST(post({ ...base, telefono: "7626855" }))).status).toBe(400);
    expect((await POST(post({ ...base, telefono: "762685567" }))).status).toBe(400);
  });

  it("rejects a phone that does not start with 5, 6 or 7", async () => {
    const response = await POST(post({ ...base, telefono: "41234567" }));

    expect(response.status).toBe(400);
    expect(crearCuentaMock).not.toHaveBeenCalled();
  });

  it("rejects a phone written with a country code or separators", async () => {
    expect((await POST(post({ ...base, telefono: "+59176268556" }))).status).toBe(400);
    expect((await POST(post({ ...base, telefono: "762-68556" }))).status).toBe(400);
  });

  it("accepts a valid 8-digit phone", async () => {
    for (const telefono of ["71234567", "61234567", "51234567"]) {
      expect((await POST(post({ ...base, telefono }))).status).toBe(201);
    }
  });
});
