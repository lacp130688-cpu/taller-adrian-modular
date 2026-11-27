import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Approval snapshot of the auth error contract.
 *
 * The ports refactor must not change a single byte of the 400/401/409 bodies:
 * an auth client branches on `error.code`, so a drift here is a breaking API
 * change even when the HTTP status stays the same.
 */
const { crearCuentaMock, detectarDuplicadosMock, signInMock } = vi.hoisted(() => ({
  crearCuentaMock: vi.fn(),
  detectarDuplicadosMock: vi.fn(),
  signInMock: vi.fn(),
}));

vi.mock("@/auth/infrastructure/repositories/crear-cuenta-con-cliente", () => ({
  crearCuentaConCliente: crearCuentaMock,
}));

vi.mock("@/cliente/application/use-cases/cliente.service", () => ({
  ClienteService: class {
    constructor() {
      return { detectarPosiblesDuplicados: detectarDuplicadosMock };
    }
  },
}));

vi.mock("@/lib/supabase/server", () => ({
  getSupabaseAnon: () => ({ auth: { signInWithPassword: signInMock } }),
}));

import { NextRequest } from "next/server";

import { ApiError } from "@/lib/errors/api-error";

import { POST as login } from "@/app/api/auth/login/route";
import { POST as register } from "@/app/api/auth/register/route";

function post(path: string, body: unknown) {
  return new NextRequest(`http://localhost${path}`, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

const registro = {
  nombres: "Ana",
  apellidos: "Pérez",
  telefono: "76268556",
  email: "ana@example.com",
  password: "secreto123",
};

beforeEach(() => {
  vi.clearAllMocks();
  detectarDuplicadosMock.mockResolvedValue([]);
  crearCuentaMock.mockResolvedValue({ id: "u1", id_cliente: 42 });
  signInMock.mockResolvedValue({ data: { session: null }, error: { message: "invalid" } });
});

describe("auth error wire snapshot", () => {
  it("keeps the 400 from account creation byte-stable", async () => {
    crearCuentaMock.mockRejectedValueOnce(
      ApiError.badRequest("No se pudo registrar el usuario", [
        "La contraseña debe tener al menos 6 caracteres y ser más segura.",
      ])
    );

    const response = await register(post("/api/auth/register", registro));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      success: false,
      error: {
        code: "BAD_REQUEST",
        message: "No se pudo registrar el usuario",
        details: ["La contraseña debe tener al menos 6 caracteres y ser más segura."],
      },
    });
  });

  it("keeps the 409 from a duplicate e-mail byte-stable", async () => {
    crearCuentaMock.mockRejectedValueOnce(
      ApiError.conflict("El correo ya está registrado", [
        "Utilice otro correo o inicie sesión con el existente.",
      ])
    );

    const response = await register(post("/api/auth/register", registro));

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      success: false,
      error: {
        code: "CONFLICT",
        message: "El correo ya está registrado",
        details: ["Utilice otro correo o inicie sesión con el existente."],
      },
    });
  });

  it("keeps the 409 from strong duplicate signals byte-stable", async () => {
    detectarDuplicadosMock.mockResolvedValueOnce([
      { id: 1, nombre: "Ana Perez", email: null, telefono: "76268556", senales: ["telefono"] },
    ]);

    const response = await register(post("/api/auth/register", registro));

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      success: false,
      error: {
        code: "POSIBLE_DUPLICADO",
        message: "Ya existe una cuenta con estos datos",
        details: [
          "Inicie sesión con la cuenta existente o comuníquese con el taller para asociar sus datos.",
        ],
      },
    });
    expect(crearCuentaMock).not.toHaveBeenCalled();
  });

  it("keeps the 401 from invalid credentials byte-stable", async () => {
    const response = await login(
      post("/api/auth/login", { email: "ana@example.com", password: "mala" })
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      success: false,
      error: {
        code: "UNAUTHORIZED",
        message: "Credenciales inválidas",
        details: ["Verifique el correo electrónico y la contraseña."],
      },
    });
  });
});
