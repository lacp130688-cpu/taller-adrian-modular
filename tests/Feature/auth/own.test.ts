import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/errors/api-error";
import type { AuthUser } from "@/lib/auth/get-user";

const { getUserMock, obtenerPorAuthUidMock } = vi.hoisted(() => ({
  getUserMock: vi.fn(),
  obtenerPorAuthUidMock: vi.fn(),
}));

vi.mock("@/lib/auth/get-user", () => ({ getUser: getUserMock }));
vi.mock("@/cliente/infrastructure/persistence/cliente.repository", () => ({
  ClienteRepository: class {
    obtenerPorAuthUid = obtenerPorAuthUidMock;
  },
}));

import {
  getClienteAutenticado,
  requireClienteActual,
  requireClienteId,
} from "@/lib/auth/own";

const request = new Request("http://localhost/api/x");

function authedAs(role: AuthUser["role"]): void {
  getUserMock.mockResolvedValue({ userId: "uuid", email: "u@x.com", role } satisfies AuthUser);
}

async function caught(fn: () => Promise<unknown>): Promise<ApiError> {
  try {
    await fn();
  } catch (error) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  throw new Error("Expected an ApiError to be thrown");
}

describe("getClienteAutenticado", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("never looks up a customer row for an ADMIN", async () => {
    authedAs("ADMIN");

    const result = await getClienteAutenticado(request);

    expect(result).toMatchObject({ role: "ADMIN", idCliente: null, nombreCliente: null });
    expect(obtenerPorAuthUidMock).not.toHaveBeenCalled();
  });

  it("treats a null role like an operator (no row lookup)", async () => {
    authedAs(null);

    const result = await getClienteAutenticado(request);

    expect(result.idCliente).toBeNull();
    expect(obtenerPorAuthUidMock).not.toHaveBeenCalled();
  });

  it("links a CLIENTE to its row through auth_uid", async () => {
    authedAs("CLIENTE");
    obtenerPorAuthUidMock.mockResolvedValue({ id: 5, nombres: "Ana", apellidos: "Perez" });

    const result = await getClienteAutenticado(request);

    expect(obtenerPorAuthUidMock).toHaveBeenCalledWith("uuid");
    expect(result).toMatchObject({ idCliente: 5, nombreCliente: "Ana Perez" });
  });

  it("reports idCliente null (not an error) when a CLIENTE has no linked row", async () => {
    authedAs("CLIENTE");
    obtenerPorAuthUidMock.mockResolvedValue(null);

    const result = await getClienteAutenticado(request);

    expect(result).toMatchObject({ idCliente: null, nombreCliente: null });
  });
});

describe("requireClienteActual", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("collapses 'not a CLIENTE' and 'no linked row' into a single 401", async () => {
    authedAs("ADMIN");
    const adminError = await caught(() => requireClienteActual(request));

    authedAs("CLIENTE");
    obtenerPorAuthUidMock.mockResolvedValue(null);
    const noRowError = await caught(() => requireClienteActual(request));

    expect(adminError.statusCode).toBe(401);
    expect(noRowError.statusCode).toBe(401);
    expect(adminError.message).toBe("Debe iniciar sesión como cliente");
  });

  it("returns the enriched principal for a CLIENTE with a row", async () => {
    authedAs("CLIENTE");
    obtenerPorAuthUidMock.mockResolvedValue({ id: 7, nombres: "Beto", apellidos: "Lopez" });

    const result = await requireClienteActual(request);

    expect(result).toMatchObject({ idCliente: 7, nombreCliente: "Beto Lopez" });
  });
});

describe("requireClienteId", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns the numeric row id for a CLIENTE", async () => {
    authedAs("CLIENTE");
    obtenerPorAuthUidMock.mockResolvedValue({ id: 9, nombre: "Carla" });

    expect(await requireClienteId(request)).toBe(9);
  });

  it("throws 401 for a non-CLIENTE", async () => {
    authedAs("ADMIN");

    expect((await caught(() => requireClienteId(request))).statusCode).toBe(401);
  });
});
