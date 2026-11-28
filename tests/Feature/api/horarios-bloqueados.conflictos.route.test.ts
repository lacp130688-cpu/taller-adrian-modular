import { beforeEach, describe, expect, it, vi } from "vitest";

const { bloqueoMock, getUserMock } = vi.hoisted(() => ({
  bloqueoMock: {
    conflictosDeBloqueo: vi.fn(),
  },
  getUserMock: vi.fn(),
}));

vi.mock("@/horario-bloqueado/application/use-cases/horario-bloqueado.service", () => ({
  HorarioBloqueadoService: class {
    constructor() {
      return bloqueoMock;
    }
  },
}));
vi.mock("@/lib/auth/get-user", () => ({ getUser: getUserMock }));

import { NextRequest } from "next/server";

import { GET } from "@/app/api/horarios-bloqueados/conflictos/route";

const admin = { userId: "a", email: "a@x.com", role: "ADMIN" };
const cliente = { userId: "c", email: "c@x.com", role: "CLIENTE" };

function get(query: string) {
  return new NextRequest(`http://localhost/api/horarios-bloqueados/conflictos${query}`);
}

beforeEach(() => vi.clearAllMocks());

describe("GET /api/horarios-bloqueados/conflictos", () => {
  it("returns the appointments inside the range for an ADMIN", async () => {
    getUserMock.mockResolvedValue(admin);
    bloqueoMock.conflictosDeBloqueo.mockResolvedValue([
      { id: 30, hora: "10:00", hora_fin: "11:00" },
    ]);

    const response = await GET(get("?fecha=2026-05-01&hora_inicio=10:00&hora_fin=11:00"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toHaveLength(1);
    expect(body.data[0].id).toBe(30);
    expect(bloqueoMock.conflictosDeBloqueo).toHaveBeenCalledWith({
      fecha: "2026-05-01",
      hora_inicio: "10:00",
      hora_fin: "11:00",
    });
  });

  it("rejects a CLIENTE", async () => {
    getUserMock.mockResolvedValue(cliente);

    const response = await GET(get("?fecha=2026-05-01&hora_inicio=10:00&hora_fin=11:00"));

    expect(response.status).toBe(403);
    expect(bloqueoMock.conflictosDeBloqueo).not.toHaveBeenCalled();
  });

  it.each([
    ["missing date", "?hora_inicio=10:00&hora_fin=11:00"],
    ["missing start", "?fecha=2026-05-01&hora_fin=11:00"],
    ["missing end", "?fecha=2026-05-01&hora_inicio=10:00"],
    ["malformed date", "?fecha=2026-13-01&hora_inicio=10:00&hora_fin=11:00"],
    ["impossible date", "?fecha=2026-02-31&hora_inicio=10:00&hora_fin=11:00"],
    ["malformed hour", "?fecha=2026-05-01&hora_inicio=25:00&hora_fin=11:00"],
  ])("rejects a request with %s", async (_label, query) => {
    getUserMock.mockResolvedValue(admin);

    const response = await GET(get(query));

    expect(response.status).toBe(400);
    expect(bloqueoMock.conflictosDeBloqueo).not.toHaveBeenCalled();
  });
});
