import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/errors/api-error";

const { citaMock, getUserMock } = vi.hoisted(() => ({
  citaMock: { disponibilidad: vi.fn() },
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

import { GET } from "@/app/api/citas/disponibilidad/route";

const admin = { userId: "a", email: "a@x.com", role: "ADMIN" };
const cliente = { userId: "c", email: "c@x.com", role: "CLIENTE" };

function get(query = "") {
  return new NextRequest(`http://localhost/api/citas/disponibilidad${query}`, { method: "GET" });
}

beforeEach(() => vi.clearAllMocks());

describe("GET /api/citas/disponibilidad", () => {
  it("returns the free slots and forwards the raw fecha", async () => {
    getUserMock.mockResolvedValue(admin);
    citaMock.disponibilidad.mockResolvedValue({ fecha: "2026-05-01", franjas: [{ hora: "09:00", disponible: true }] });

    const response = await GET(get("?fecha=2026-05-01"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.message).toBe("Disponibilidad obtenida");
    expect(body.data).toEqual({ fecha: "2026-05-01", franjas: [{ hora: "09:00", disponible: true }] });
    expect(citaMock.disponibilidad).toHaveBeenCalledWith("2026-05-01");
  });

  it("is NOT admin-only: a CLIENTE may read availability", async () => {
    getUserMock.mockResolvedValue(cliente);
    citaMock.disponibilidad.mockResolvedValue({ fecha: "2026-05-01", franjas: [] });

    const response = await GET(get("?fecha=2026-05-01"));

    expect(response.status).toBe(200);
  });

  it("forwards a null fecha so the service can own the 400", async () => {
    getUserMock.mockResolvedValue(admin);
    citaMock.disponibilidad.mockRejectedValue(ApiError.badRequest("La fecha es obligatoria"));

    const response = await GET(get());

    expect(response.status).toBe(400);
    expect(citaMock.disponibilidad).toHaveBeenCalledWith(null);
  });

  it("answers 401 when there is no token", async () => {
    getUserMock.mockRejectedValue(ApiError.unauthorized());

    expect((await GET(get("?fecha=2026-05-01"))).status).toBe(401);
  });
});
