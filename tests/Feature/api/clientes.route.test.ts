import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/errors/api-error";

const { clienteMock, getUserMock } = vi.hoisted(() => ({
  clienteMock: { listar: vi.fn(), crear: vi.fn() },
  getUserMock: vi.fn(),
}));

vi.mock("@/cliente/application/use-cases/cliente.service", () => ({
  ClienteService: class {
    constructor() {
      return clienteMock;
    }
  },
}));
vi.mock("@/lib/auth/get-user", () => ({ getUser: getUserMock }));

import { NextRequest } from "next/server";

import { GET, POST } from "@/app/api/clientes/route";

const admin = { userId: "a", email: "a@x.com", role: "ADMIN" };
const cliente = { userId: "c", email: "c@x.com", role: "CLIENTE" };

function get(url = "http://localhost/api/clientes") {
  return new NextRequest(url, { method: "GET" });
}

function post(body: unknown) {
  return new NextRequest("http://localhost/api/clientes", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

const base = {
  nombre: "Luis Antonio Cocaure Pinto",
  telefono: "76268556",
  email: "luchex130688@hotmail.com",
};

/** The candidate list the service attaches to the duplicate conflict. */
const posiblesDuplicados = [
  {
    id: 1,
    nombre: "Luis Antonio Cocaure Pinto",
    email: "luchex130688@gmail.com",
    telefono: "76268556",
    senales: ["email_local", "telefono", "nombre_similar"],
  },
];

beforeEach(() => vi.clearAllMocks());

describe("GET /api/clientes", () => {
  it("forwards the buscar term to the service", async () => {
    getUserMock.mockResolvedValue(admin);
    clienteMock.listar.mockResolvedValue({ data: [], total: 0 });

    const response = await GET(get("http://localhost/api/clientes?buscar=juan"));

    expect(response.status).toBe(200);
    expect(clienteMock.listar).toHaveBeenCalledWith(
      { from: 0, to: 49, limit: 50, offset: 0 },
      "juan"
    );
  });

  it("omits the term when buscar is absent", async () => {
    getUserMock.mockResolvedValue(admin);
    clienteMock.listar.mockResolvedValue({ data: [], total: 0 });

    await GET(get());

    expect(clienteMock.listar).toHaveBeenCalledWith(
      { from: 0, to: 49, limit: 50, offset: 0 },
      undefined
    );
  });

  it("treats a blank buscar as absent", async () => {
    getUserMock.mockResolvedValue(admin);
    clienteMock.listar.mockResolvedValue({ data: [], total: 0 });

    await GET(get("http://localhost/api/clientes?buscar=%20%20"));

    expect(clienteMock.listar).toHaveBeenCalledWith(
      { from: 0, to: 49, limit: 50, offset: 0 },
      undefined
    );
  });

  it("ignores unknown query parameters instead of breaking the list", async () => {
    getUserMock.mockResolvedValue(admin);
    clienteMock.listar.mockResolvedValue({ data: [], total: 0 });

    const response = await GET(get("http://localhost/api/clientes?ordenar=nombre"));

    expect(response.status).toBe(200);
  });

  it("answers 401 unauthenticated and 403 for a non-admin", async () => {
    getUserMock.mockRejectedValue(ApiError.unauthorized());
    expect((await GET(get())).status).toBe(401);

    getUserMock.mockResolvedValue(cliente);
    expect((await GET(get())).status).toBe(403);
  });
});

describe("POST /api/clientes", () => {
  it("creates the customer and answers 201 when nothing resembles an existing one", async () => {
    getUserMock.mockResolvedValue(admin);
    clienteMock.crear.mockResolvedValue({ id: 7, nombre: base.nombre });

    const response = await POST(post(base));
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.message).toBe("Cliente creado");
    expect(clienteMock.crear).toHaveBeenCalledWith(
      expect.objectContaining({ nombre: base.nombre, email: base.email }),
      { forzar: false }
    );
  });

  it("answers 409 with the candidate list when a possible duplicate matches", async () => {
    getUserMock.mockResolvedValue(admin);
    clienteMock.crear.mockRejectedValue(
      ApiError.posibleDuplicado(
        "Posible cliente duplicado",
        ["Ya existe un cliente con datos similares."],
        { posibles_duplicados: posiblesDuplicados }
      )
    );

    const response = await POST(post(base));
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body.error.code).toBe("POSIBLE_DUPLICADO");
    expect(body.error.message).toBe("Posible cliente duplicado");
    expect(body.error.datos.posibles_duplicados).toEqual(posiblesDuplicados);
  });

  it("creates the customer when the administrator forces it", async () => {
    getUserMock.mockResolvedValue(admin);
    clienteMock.crear.mockResolvedValue({ id: 7, nombre: base.nombre });

    const response = await POST(post({ ...base, forzar: true }));

    expect(response.status).toBe(201);
    expect(clienteMock.crear).toHaveBeenCalledWith(
      expect.objectContaining({ nombre: base.nombre, email: base.email }),
      { forzar: true }
    );
  });

  it("does not send the forzar flag to the service as customer data", async () => {
    getUserMock.mockResolvedValue(admin);
    clienteMock.crear.mockResolvedValue({ id: 7, nombre: base.nombre });

    await POST(post({ ...base, forzar: true }));

    const [datos] = clienteMock.crear.mock.calls[0];

    expect(datos).not.toHaveProperty("forzar");
    expect(Object.keys(datos).sort()).toEqual([
      "apellidos",
      "direccion",
      "email",
      "nombre",
      "nombres",
      "rango",
      "telefono",
    ]);
  });

  it("still rejects an unknown key: the schema stays strict", async () => {
    getUserMock.mockResolvedValue(admin);

    const response = await POST(post({ ...base, id: 7 }));

    expect(response.status).toBe(400);
    expect(clienteMock.crear).not.toHaveBeenCalled();
  });

  it("answers 401 unauthenticated and 403 for a non-admin", async () => {
    getUserMock.mockRejectedValue(ApiError.unauthorized());
    expect((await POST(post(base))).status).toBe(401);

    getUserMock.mockResolvedValue(cliente);
    expect((await POST(post(base))).status).toBe(403);
  });
});
