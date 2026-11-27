import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The registration endpoint is PUBLIC, so its validation IS the only gate a
 * customer meets before touching the database. These tests pin the phone and
 * the name rules on that path: a customer who signs up with an unreachable
 * phone is a customer the workshop can never call back, and a name with
 * digits is a name the workshop can never find again.
 *
 * NOTE: this endpoint has its OWN body schema (a public sign-up must not
 * accept the fields only an administrator may set), so it is a SECOND gate
 * with its own rules - and a second gate is a second chance to be weaker.
 * These tests exist to pin that it is not.
 *
 * DUPLICATE DETECTION
 * A customer of this workshop registered twice with two e-mails that share
 * the local part (`luchex130688@gmail.com` and `luchex130688@hotmail.com`).
 * The endpoint now rejects that BEFORE creating the auth account, and the
 * rejection NEVER discloses the existing customer's data: this route is
 * public, so it must not become a directory of the workshop's clients.
 */
const { crearCuentaMock, detectarDuplicadosMock } = vi.hoisted(() => ({
  crearCuentaMock: vi.fn(),
  detectarDuplicadosMock: vi.fn(),
}));

vi.mock("@/auth/infrastructure/repositories/crear-cuenta-con-cliente", () => ({
  crearCuentaConCliente: crearCuentaMock,
}));

// The service is the only thing that touches the database from this route, so
// mocking it is how the database access is faked here. The route imports the
// service by its own subpath, so the mock must use that exact specifier: the
// barrel `@/lib/services` is a different module and would leave the real
// database access in place (500 instead of the expected 201/409).
vi.mock("@/cliente/application/use-cases/cliente.service", () => ({
  ClienteService: class {
    constructor() {
      return { detectarPosiblesDuplicados: detectarDuplicadosMock };
    }
  },
}));

import { NextRequest } from "next/server";

import { POST } from "@/app/api/auth/register/route";

function post(body: unknown) {
  return new NextRequest("http://localhost/api/auth/register", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

const base = {
  nombre: "Ana Perez",
  telefono: "76268556",
  email: "ana@example.com",
  password: "secreto123",
};

/** Candidate that shares the e-mail local part with the registration. */
const candidatoPorEmail = {
  id: 1,
  nombre: "Luis Antonio Cocaure Pinto",
  email: "luchex130688@gmail.com",
  telefono: null,
  senales: ["email_local"],
};

/** Candidate that shares the phone with the registration. */
const candidatoPorTelefono = {
  id: 2,
  nombre: "Carlos Alberto Mendoza",
  email: null,
  telefono: "76268556",
  senales: ["telefono"],
};

/** Candidate whose name only resembles the registration: a homonym. */
const candidatoPorNombre = {
  id: 3,
  nombre: "Ana Perez",
  email: "otra@example.com",
  telefono: "71234567",
  senales: ["nombre_similar"],
};

beforeEach(() => {
  vi.clearAllMocks();
  crearCuentaMock.mockResolvedValue({ id: "u1", id_cliente: 42 });
  detectarDuplicadosMock.mockResolvedValue([]);
});

describe("POST /api/auth/register", () => {
  it("accepts a valid 8-digit phone", async () => {
    const response = await POST(post(base));

    expect(response.status).toBe(201);
    expect(crearCuentaMock).toHaveBeenCalledWith(
      expect.objectContaining({ telefono: "76268556" })
    );
  });

  it("rejects a phone that does not start with 5, 6 or 7", async () => {
    const response = await POST(post({ ...base, telefono: "41234567" }));

    expect(response.status).toBe(400);
    expect(crearCuentaMock).not.toHaveBeenCalled();
  });

  it("rejects a phone that is not 8 digits", async () => {
    expect((await POST(post({ ...base, telefono: "7626855" }))).status).toBe(400);
    expect((await POST(post({ ...base, telefono: "762685567" }))).status).toBe(400);
  });

  it("rejects a phone written with a country code or separators", async () => {
    expect((await POST(post({ ...base, telefono: "+59176268556" }))).status).toBe(400);
    expect((await POST(post({ ...base, telefono: "762-68556" }))).status).toBe(400);
  });

  it("rejects a missing phone", async () => {
    const response = await POST(post({ ...base, telefono: undefined }));

    expect(response.status).toBe(400);
    expect(crearCuentaMock).not.toHaveBeenCalled();
  });

  /**
   * REGRESSION: the public sign-up had its OWN body schema, and that schema
   * only checked `.min(2)` on the name - so "Juan2 Perez" was accepted here
   * while the admin panel rejected it. Caught by a smoke test against
   * production, not by a unit test: the rules were correct in
   * `ClienteCreateSchema`, but this gate never applied them.
   */
  it("rejects a name with digits", async () => {
    const response = await POST(post({ ...base, nombre: "Juan2 Perez" }));

    expect(response.status).toBe(400);
    expect(crearCuentaMock).not.toHaveBeenCalled();
  });

  it("rejects a name with symbols or markup", async () => {
    expect((await POST(post({ ...base, nombre: "Juan@perez" }))).status).toBe(400);
    expect((await POST(post({ ...base, nombre: "<script>alert(1)</script>" }))).status).toBe(400);
  });

  it("rejects a name with a single word", async () => {
    const response = await POST(post({ ...base, nombre: "Jhkhpojojoj" }));

    expect(response.status).toBe(400);
    expect(crearCuentaMock).not.toHaveBeenCalled();
  });

  // The public gate applies the same atomic name rule as the admin gate: the
  // legacy `nombre` is split into `nombres`/`apellidos` of 3-12 letters each,
  // so separators such as hyphens, apostrophes and initials are rejected.
  it("accepts accented names made of valid name words", async () => {
    for (const nombre of ["José María", "Ñusta Marina", "Ana María Pérez"]) {
      const response = await POST(post({ ...base, nombre }));

      expect(response.status).toBe(201);
    }
  });

  describe("duplicate detection", () => {
    it("rejects the registration when another customer shares the e-mail local part", async () => {
      detectarDuplicadosMock.mockResolvedValue([candidatoPorEmail]);

      const response = await POST(post({ ...base, email: "luchex130688@hotmail.com" }));
      const body = await response.json();

      expect(response.status).toBe(409);
      expect(body.error.code).toBe("POSIBLE_DUPLICADO");
      expect(crearCuentaMock).not.toHaveBeenCalled();
    });

    it("rejects the registration when another customer shares the phone", async () => {
      detectarDuplicadosMock.mockResolvedValue([candidatoPorTelefono]);

      const response = await POST(post(base));
      const body = await response.json();

      expect(response.status).toBe(409);
      expect(body.error.code).toBe("POSIBLE_DUPLICADO");
      expect(crearCuentaMock).not.toHaveBeenCalled();
    });

    it("never discloses the existing customer's data to an anonymous caller", async () => {
      detectarDuplicadosMock.mockResolvedValue([candidatoPorEmail]);

      const response = await POST(post({ ...base, email: "luchex130688@hotmail.com" }));
      const body = await response.json();

      expect(response.status).toBe(409);
      expect(body.error.datos).toBeUndefined();
      expect(JSON.stringify(body)).not.toContain("luchex130688@gmail.com");
      expect(JSON.stringify(body)).not.toContain("Luis Antonio Cocaure Pinto");
    });

    it("accepts the registration when only the name resembles another customer", async () => {
      detectarDuplicadosMock.mockResolvedValue([candidatoPorNombre]);

      const response = await POST(post(base));

      expect(response.status).toBe(201);
      expect(crearCuentaMock).toHaveBeenCalled();
    });

    it("checks the duplicates BEFORE creating the account", async () => {
      detectarDuplicadosMock.mockResolvedValue([candidatoPorEmail]);

      await POST(post({ ...base, email: "luchex130688@hotmail.com" }));

      expect(detectarDuplicadosMock).toHaveBeenCalledWith({
        nombre: "Ana Perez",
        telefono: "76268556",
        email: "luchex130688@hotmail.com",
      });
      expect(crearCuentaMock).not.toHaveBeenCalled();
    });
  });
});
