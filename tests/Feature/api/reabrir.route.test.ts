import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/errors/api-error";

// The route instantiates the service at module scope; inject a fake instead.
const { servicioMock, getUserMock } = vi.hoisted(() => ({
  servicioMock: { reabrir: vi.fn() },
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

import { POST } from "@/app/api/servicios/[id]/reabrir/route";

const admin = { userId: "a", email: "a@x.com", role: "ADMIN" };
const cliente = { userId: "c", email: "c@x.com", role: "CLIENTE" };

function post(id: string) {
  return new NextRequest(`http://localhost/api/servicios/${id}/reabrir`, { method: "POST" });
}

/** Next.js hands dynamic segments through this object. */
function ctx(id: string) {
  return { params: { id } };
}

beforeEach(() => vi.clearAllMocks());

describe("POST /api/servicios/[id]/reabrir", () => {
  it("reabre la orden y responde 200 para un admin", async () => {
    getUserMock.mockResolvedValue(admin);
    servicioMock.reabrir.mockResolvedValue({ id: 5, estado: "EN_PROCESO" });

    const response = await POST(post("5"), ctx("5"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.message).toBe("Trabajo reabierto");
    expect(body.data).toEqual({ id: 5, estado: "EN_PROCESO" });
  });

  it("llama al servicio con el id parseado (sin usuario)", async () => {
    getUserMock.mockResolvedValue(admin);
    servicioMock.reabrir.mockResolvedValue({ id: 5 });

    await POST(post("5"), ctx("5"));

    expect(servicioMock.reabrir).toHaveBeenCalledWith(5);
  });

  it("responde 400 para un id no numérico sin llamar al servicio", async () => {
    getUserMock.mockResolvedValue(admin);

    const response = await POST(post("abc"), ctx("abc"));

    expect(response.status).toBe(400);
    expect(servicioMock.reabrir).not.toHaveBeenCalled();
  });

  it("responde 404 cuando la orden de servicio no existe", async () => {
    getUserMock.mockResolvedValue(admin);
    servicioMock.reabrir.mockRejectedValue(ApiError.notFound("Orden de servicio no encontrada"));

    expect((await POST(post("9"), ctx("9"))).status).toBe(404);
  });

  it("responde 409 cuando la orden no está concluida", async () => {
    getUserMock.mockResolvedValue(admin);
    servicioMock.reabrir.mockRejectedValue(
      ApiError.conflict("La orden de servicio no está concluida")
    );

    const response = await POST(post("5"), ctx("5"));

    expect(response.status).toBe(409);
    expect((await response.json()).error.message).toBe("La orden de servicio no está concluida");
  });

  it("responde 401 sin autenticar y 403 para un usuario no admin", async () => {
    getUserMock.mockRejectedValue(ApiError.unauthorized());
    expect((await POST(post("5"), ctx("5"))).status).toBe(401);

    getUserMock.mockResolvedValue(cliente);
    expect((await POST(post("5"), ctx("5"))).status).toBe(403);
  });
});
