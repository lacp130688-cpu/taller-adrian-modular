import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/errors/api-error";

// The route instantiates the service at module scope; inject a fake instead.
const { servicioMock, getUserMock } = vi.hoisted(() => ({
  servicioMock: { listar: vi.fn(), crear: vi.fn() },
  getUserMock: vi.fn(),
}));

vi.mock("@/servicio/application/use-cases/servicio.service", () => ({
  ServicioService: class {
    constructor() {
      return servicioMock;
    }
  },
}));
vi.mock("@/lib/auth/get-user", () => ({ getUser: getUserMock }));

import { NextRequest } from "next/server";

import { GET, POST } from "@/app/api/servicios/route";

const admin = { userId: "a", email: "a@x.com", role: "ADMIN" };
const cliente = { userId: "c", email: "c@x.com", role: "CLIENTE" };

function get(url = "http://localhost/api/servicios") {
  return new NextRequest(url, { method: "GET" });
}

function post(body: string) {
  return new NextRequest("http://localhost/api/servicios", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/servicios", () => {
  it("returns the paginated envelope for an admin", async () => {
    getUserMock.mockResolvedValue(admin);
    servicioMock.listar.mockResolvedValue({ data: [{ id: 1 }], total: 1 });

    const response = await GET(get());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.message).toBe("Servicios obtenidos");
    expect(body.data).toEqual({ data: [{ id: 1 }], meta: { total: 1, limit: 50, offset: 0 } });
  });

  it("passes the parsed pagination through to the service", async () => {
    getUserMock.mockResolvedValue(admin);
    servicioMock.listar.mockResolvedValue({ data: [], total: 0 });

    await GET(get("http://localhost/api/servicios?page=2&limit=10"));

    expect(servicioMock.listar).toHaveBeenCalledWith(
      { from: 10, to: 19, limit: 10, offset: 10 },
      undefined
    );
  });

  it("forwards a valid estado filter to the service", async () => {
    getUserMock.mockResolvedValue(admin);
    servicioMock.listar.mockResolvedValue({ data: [], total: 0 });

    const response = await GET(get("http://localhost/api/servicios?estado=pendiente"));

    expect(response.status).toBe(200);
    expect(servicioMock.listar).toHaveBeenCalledWith(
      { from: 0, to: 49, limit: 50, offset: 0 },
      "pendiente"
    );
  });

  it("rejects an unknown estado with a 400 instead of ignoring the filter", async () => {
    getUserMock.mockResolvedValue(admin);

    const response = await GET(get("http://localhost/api/servicios?estado=terminada"));

    expect(response.status).toBe(400);
    expect((await response.json()).error.message).toBe("El parámetro estado no es válido");
    expect(servicioMock.listar).not.toHaveBeenCalled();
  });

  it("answers 401 when the caller is not authenticated", async () => {
    getUserMock.mockRejectedValue(ApiError.unauthorized());

    const response = await GET(get());

    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHORIZED");
  });

  it("answers 403 for an authenticated non-admin", async () => {
    getUserMock.mockResolvedValue(cliente);

    const response = await GET(get());

    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("FORBIDDEN");
  });
});

describe("POST /api/servicios", () => {
  it("creates a service order and answers 201", async () => {
    getUserMock.mockResolvedValue(admin);
    servicioMock.crear.mockResolvedValue({ id: 9, id_vehiculo: 1 });

    const response = await POST(post(JSON.stringify({ id_vehiculo: 1, mano_obra: 100 })));
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.message).toBe("Servicio creado");
    expect(body.data).toEqual({ id: 9, id_vehiculo: 1 });
  });

  it("answers 400 when the body fails validation", async () => {
    getUserMock.mockResolvedValue(admin);

    const response = await POST(post(JSON.stringify({ id_vehiculo: 0 })));

    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("BAD_REQUEST");
  });

  it("answers 400 (not 500) when the body is not valid JSON", async () => {
    getUserMock.mockResolvedValue(admin);

    const response = await POST(post("{ not json"));

    expect(response.status).toBe(400);
    expect((await response.json()).error.message).toBe("El cuerpo de la petición no es un JSON válido");
  });

  it("answers 403 before reading the body for a non-admin", async () => {
    getUserMock.mockResolvedValue(cliente);

    const response = await POST(post(JSON.stringify({ id_vehiculo: 1 })));

    expect(response.status).toBe(403);
    expect(servicioMock.crear).not.toHaveBeenCalled();
  });
});
