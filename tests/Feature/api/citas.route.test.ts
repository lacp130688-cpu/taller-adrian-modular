import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/errors/api-error";

const { citaMock, getUserMock } = vi.hoisted(() => ({
  citaMock: { listar: vi.fn(), crear: vi.fn(), disponibilidad: vi.fn() },
  getUserMock: vi.fn(),
}));

vi.mock("@/cita/application/use-cases/cita.service", () => ({
  CitaService: class {
    constructor() {
      return citaMock;
    }
  },
}));
vi.mock("@/lib/auth/get-user", () => ({ getUser: getUserMock }));

import { NextRequest } from "next/server";

import { GET, POST } from "@/app/api/citas/route";

const admin = { userId: "a", email: "a@x.com", role: "ADMIN" };
const cliente = { userId: "c", email: "c@x.com", role: "CLIENTE" };

function get(url = "http://localhost/api/citas") {
  return new NextRequest(url, { method: "GET" });
}
function post(body: string) {
  return new NextRequest("http://localhost/api/citas", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
}

beforeEach(() => vi.clearAllMocks());

describe("GET /api/citas", () => {
  it("returns the paginated envelope and forwards a valid estado filter", async () => {
    getUserMock.mockResolvedValue(admin);
    citaMock.listar.mockResolvedValue({ data: [{ id: 1 }], total: 1 });

    const response = await GET(get("http://localhost/api/citas?estado=ATENDIDA"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.message).toBe("Citas obtenidas");
    expect(citaMock.listar).toHaveBeenCalledWith(
      { from: 0, to: 49, limit: 50, offset: 0 },
      "ATENDIDA",
      undefined,
      undefined
    );
  });

  it("rejects an unknown estado with a 400 instead of ignoring the filter", async () => {
    getUserMock.mockResolvedValue(admin);

    const response = await GET(get("http://localhost/api/citas?estado=BORRADA"));

    expect(response.status).toBe(400);
    expect(citaMock.listar).not.toHaveBeenCalled();
  });

  it("omits the filter when estado is absent", async () => {
    getUserMock.mockResolvedValue(admin);
    citaMock.listar.mockResolvedValue({ data: [], total: 0 });

    await GET(get());

    expect(citaMock.listar).toHaveBeenCalledWith(
      { from: 0, to: 49, limit: 50, offset: 0 },
      undefined,
      undefined,
      undefined
    );
  });

  it("forwards a valid fecha filter", async () => {
    getUserMock.mockResolvedValue(admin);
    citaMock.listar.mockResolvedValue({ data: [], total: 0 });

    await GET(get("http://localhost/api/citas?fecha=2026-05-01"));

    expect(citaMock.listar).toHaveBeenCalledWith(
      { from: 0, to: 49, limit: 50, offset: 0 },
      undefined,
      undefined,
      "2026-05-01"
    );
  });

  it("rejects a malformed fecha with a 400 instead of ignoring the filter", async () => {
    getUserMock.mockResolvedValue(admin);

    const response = await GET(get("http://localhost/api/citas?fecha=01-05-2026"));

    expect(response.status).toBe(400);
    expect(citaMock.listar).not.toHaveBeenCalled();
  });

  it("rejects an impossible fecha such as 2026-02-31", async () => {
    getUserMock.mockResolvedValue(admin);

    const response = await GET(get("http://localhost/api/citas?fecha=2026-02-31"));

    expect(response.status).toBe(400);
    expect(citaMock.listar).not.toHaveBeenCalled();
  });

  it("forwards a buscar term", async () => {
    getUserMock.mockResolvedValue(admin);
    citaMock.listar.mockResolvedValue({ data: [], total: 0 });

    await GET(get("http://localhost/api/citas?buscar=ABC"));

    expect(citaMock.listar).toHaveBeenCalledWith(
      { from: 0, to: 49, limit: 50, offset: 0 },
      undefined,
      "ABC",
      undefined
    );
  });

  it("treats a blank buscar as absent", async () => {
    getUserMock.mockResolvedValue(admin);
    citaMock.listar.mockResolvedValue({ data: [], total: 0 });

    await GET(get("http://localhost/api/citas?buscar=%20%20"));

    expect(citaMock.listar).toHaveBeenCalledWith(
      { from: 0, to: 49, limit: 50, offset: 0 },
      undefined,
      undefined,
      undefined
    );
  });

  it("combines buscar and fecha in one request", async () => {
    getUserMock.mockResolvedValue(admin);
    citaMock.listar.mockResolvedValue({ data: [], total: 0 });

    await GET(get("http://localhost/api/citas?buscar=ABC&fecha=2026-05-01&estado=PROGRAMADA"));

    expect(citaMock.listar).toHaveBeenCalledWith(
      { from: 0, to: 49, limit: 50, offset: 0 },
      "PROGRAMADA",
      "ABC",
      "2026-05-01"
    );
  });

  it("answers 401 unauthenticated and 403 for a non-admin", async () => {
    getUserMock.mockRejectedValue(ApiError.unauthorized());
    expect((await GET(get())).status).toBe(401);

    getUserMock.mockResolvedValue(cliente);
    expect((await GET(get())).status).toBe(403);
  });
});

describe("POST /api/citas", () => {
  it("creates an appointment and answers 201", async () => {
    getUserMock.mockResolvedValue(admin);
    citaMock.crear.mockResolvedValue({ id: 3 });

    const response = await POST(post(JSON.stringify({ id_vehiculo: 1, fecha: "2026-05-01", hora: "10:00" })));
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.message).toBe("Cita creada");
  });

  it("surfaces a 409 HORARIO_OCUPADO from the service", async () => {
    getUserMock.mockResolvedValue(admin);
    citaMock.crear.mockRejectedValue(ApiError.horarioOcupado());

    const response = await POST(post(JSON.stringify({ id_vehiculo: 1, fecha: "2026-05-01", hora: "10:00" })));

    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("HORARIO_OCUPADO");
  });

  it("answers 400 on a schema violation", async () => {
    getUserMock.mockResolvedValue(admin);

    const response = await POST(post(JSON.stringify({ id_vehiculo: 1, fecha: "2026-05-01", hora: "99:99" })));

    expect(response.status).toBe(400);
  });
});
