import { beforeEach, describe, expect, it, vi } from "vitest";

const { bloqueoMock, getUserMock } = vi.hoisted(() => ({
  bloqueoMock: {
    recordatoriosAbastecimientoPendientes: vi.fn(),
    atenderRecordatorioAbastecimiento: vi.fn(),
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

import { GET, POST } from "@/app/api/horarios-bloqueados/abastecimiento/route";

const admin = { userId: "a", email: "a@x.com", role: "ADMIN" };
const cliente = { userId: "c", email: "c@x.com", role: "CLIENTE" };

function get() {
  return new NextRequest("http://localhost/api/horarios-bloqueados/abastecimiento");
}

function post(body: unknown) {
  return new NextRequest("http://localhost/api/horarios-bloqueados/abastecimiento", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => vi.clearAllMocks());

describe("GET /api/horarios-bloqueados/abastecimiento", () => {
  it("returns the pending reminders for an ADMIN", async () => {
    getUserMock.mockResolvedValue(admin);
    bloqueoMock.recordatoriosAbastecimientoPendientes.mockResolvedValue([
      { id: 3, minutos_restantes: 8, vencido: false },
    ]);

    const response = await GET(get());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toHaveLength(1);
    expect(body.data[0].id).toBe(3);
  });

  it("rejects a CLIENTE", async () => {
    getUserMock.mockResolvedValue(cliente);

    const response = await GET(get());

    expect(response.status).toBe(403);
    expect(bloqueoMock.recordatoriosAbastecimientoPendientes).not.toHaveBeenCalled();
  });
});

describe("POST /api/horarios-bloqueados/abastecimiento", () => {
  it("acknowledges the reminder", async () => {
    getUserMock.mockResolvedValue(admin);
    bloqueoMock.atenderRecordatorioAbastecimiento.mockResolvedValue({
      id: 3,
      recordatorio_atendido_at: "2026-05-01T10:00:00Z",
    });

    const response = await POST(post({ id: 3 }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(bloqueoMock.atenderRecordatorioAbastecimiento).toHaveBeenCalledWith(3);
    expect(body.data.recordatorio_atendido_at).toBe("2026-05-01T10:00:00Z");
  });

  it.each([
    ["zero", 0],
    ["negative", -1],
    ["decimal", 1.5],
    ["string", "3"],
    ["missing", undefined],
  ])("rejects an id that is %s", async (_label, id) => {
    getUserMock.mockResolvedValue(admin);

    const response = await POST(post(id === undefined ? {} : { id }));

    expect(response.status).toBe(400);
    expect(bloqueoMock.atenderRecordatorioAbastecimiento).not.toHaveBeenCalled();
  });

  it("rejects an unknown extra field", async () => {
    getUserMock.mockResolvedValue(admin);

    const response = await POST(post({ id: 3, fecha: "2026-05-01" }));

    expect(response.status).toBe(400);
    expect(bloqueoMock.atenderRecordatorioAbastecimiento).not.toHaveBeenCalled();
  });
});
