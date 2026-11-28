import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/errors/api-error";

// The route instantiates the service at module scope; inject a fake instead.
const { servicioMock, getUserMock } = vi.hoisted(() => ({
  servicioMock: { concluir: vi.fn() },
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

import { POST } from "@/app/api/servicios/[id]/concluir/route";

const admin = { userId: "a", email: "a@x.com", role: "ADMIN" };
const cliente = { userId: "c", email: "c@x.com", role: "CLIENTE" };

function post(id: string) {
  return new NextRequest(`http://localhost/api/servicios/${id}/concluir`, { method: "POST" });
}

/** Next.js hands dynamic segments through this object. */
function ctx(id: string) {
  return { params: { id } };
}

beforeEach(() => vi.clearAllMocks());

describe("POST /api/servicios/[id]/concluir", () => {
  it("concluye la orden y responde 200 para un admin", async () => {
    getUserMock.mockResolvedValue(admin);
    servicioMock.concluir.mockResolvedValue({ id: 5, estado: "CONCLUIDO" });

    const response = await POST(post("5"), ctx("5"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.message).toBe("Trabajo concluido");
    expect(body.data).toEqual({ id: 5, estado: "CONCLUIDO" });
  });

  it("reenvía el usuario autenticado al servicio para llenar concluido_por", async () => {
    getUserMock.mockResolvedValue(admin);
    servicioMock.concluir.mockResolvedValue({ id: 5 });

    await POST(post("5"), ctx("5"));

    expect(servicioMock.concluir).toHaveBeenCalledWith(5, admin);
  });

  it("responde 400 para un id no numérico sin llamar al servicio", async () => {
    getUserMock.mockResolvedValue(admin);

    const response = await POST(post("abc"), ctx("abc"));

    expect(response.status).toBe(400);
    expect(servicioMock.concluir).not.toHaveBeenCalled();
  });

  it("responde 404 cuando la orden de servicio no existe", async () => {
    getUserMock.mockResolvedValue(admin);
    servicioMock.concluir.mockRejectedValue(ApiError.notFound("Orden de servicio no encontrada"));

    expect((await POST(post("9"), ctx("9"))).status).toBe(404);
  });

  it("responde 409 cuando la orden ya está concluida", async () => {
    getUserMock.mockResolvedValue(admin);
    servicioMock.concluir.mockRejectedValue(
      ApiError.conflict("La orden de servicio ya está concluida")
    );

    const response = await POST(post("5"), ctx("5"));

    expect(response.status).toBe(409);
    expect((await response.json()).error.message).toBe("La orden de servicio ya está concluida");
  });

  it("responde 401 sin autenticar y 403 para un usuario no admin", async () => {
    getUserMock.mockRejectedValue(ApiError.unauthorized());
    expect((await POST(post("5"), ctx("5"))).status).toBe(401);

    getUserMock.mockResolvedValue(cliente);
    expect((await POST(post("5"), ctx("5"))).status).toBe(403);
  });
});
