import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CitaService } from "@/cita/application/use-cases/cita.service";
import type { HorarioBloqueadoService } from "@/horario-bloqueado/application/use-cases/horario-bloqueado.service";

/** Byte-level approval of the blocked-range and availability reads. */
const estado = vi.hoisted(() => ({
  pendientes: vi.fn(), atender: vi.fn(), conflictos: vi.fn(), disponibilidad: vi.fn(),
  getUser: vi.fn(), requireAdmin: vi.fn(),
}));
vi.mock("@/horario-bloqueado/application/use-cases/horario-bloqueado.service", () => ({
  HorarioBloqueadoService: class {
    recordatoriosAbastecimientoPendientes(...a: Parameters<HorarioBloqueadoService["recordatoriosAbastecimientoPendientes"]>) { return estado.pendientes(...a); }
    atenderRecordatorioAbastecimiento(...a: Parameters<HorarioBloqueadoService["atenderRecordatorioAbastecimiento"]>) { return estado.atender(...a); }
    conflictosDeBloqueo(...a: Parameters<HorarioBloqueadoService["conflictosDeBloqueo"]>) { return estado.conflictos(...a); }
  },
}));
vi.mock("@/cita/application/use-cases/cita.service", () => ({
  CitaService: class {
    disponibilidad(...a: Parameters<CitaService["disponibilidad"]>) { return estado.disponibilidad(...a); }
  },
}));
vi.mock("@/lib/auth/get-user", () => ({ getUser: estado.getUser }));
vi.mock("@/lib/auth/permissions", () => ({ requireAdmin: estado.requireAdmin }));

import { NextRequest } from "next/server";
import { GET as getDisponibilidad } from "@/app/api/citas/disponibilidad/route";
import { GET as getAbastecimiento, POST as postAbastecimiento } from "@/app/api/horarios-bloqueados/abastecimiento/route";
import { GET as getConflictos } from "@/app/api/horarios-bloqueados/conflictos/route";

const pendiente = {
  id: 1, fecha: "2026-05-01", hora_inicio: "09:00:00", hora_fin: "10:00:00", motivo: null,
  recordatorio_minutos: 15, minutos_restantes: 10, vencido: false,
};
const bloqueo = { ...pendiente, recordatorio_atendido_at: "2026-05-01T10:00:00.000Z" };
const conflicto = {
  id: 30, hora: "10:00", hora_fin: "11:00", duracion_minutos: 60, estado: "PROGRAMADA",
  descripcion: null, vehiculo: null, cliente: null,
};
const disponibilidad = {
  fecha: "2026-05-01",
  franjas: [{ hora: "09:00", disponible: true }, { hora: "10:00", disponible: false, motivo: "bloqueada" }],
};
const sobre = (data: unknown, message: string) =>
  `{"success":true,"data":${JSON.stringify(data)},"message":"${message}"}`;

beforeEach(() => {
  vi.clearAllMocks();
  estado.getUser.mockResolvedValue({ userId: "a", email: "a@x.com", role: "ADMIN" });
  estado.requireAdmin.mockResolvedValue(undefined);
  estado.pendientes.mockResolvedValue([pendiente]);
  estado.atender.mockResolvedValue(bloqueo);
  estado.conflictos.mockResolvedValue([conflicto]);
  estado.disponibilidad.mockResolvedValue(disponibilidad);
});

describe("horario-bloqueado wire snapshot", () => {
  it("keeps the pending-reminders response byte-stable", async () => {
    const r = await getAbastecimiento(new NextRequest("http://localhost/api/horarios-bloqueados/abastecimiento"));
    expect(r.status).toBe(200);
    expect(await r.text()).toBe(sobre([pendiente], "Recordatorios de abastecimiento obtenidos"));
  });
  it("keeps the acknowledgement response byte-stable", async () => {
    const r = await postAbastecimiento(new NextRequest("http://localhost/api/horarios-bloqueados/abastecimiento", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: 1 }) }));
    expect(r.status).toBe(200);
    expect(await r.text()).toBe(sobre(bloqueo, "Recordatorio de abastecimiento marcado como atendido"));
    expect(estado.atender).toHaveBeenCalledWith(1);
  });
  it("keeps the advisory conflict response byte-stable", async () => {
    const r = await getConflictos(new NextRequest("http://localhost/api/horarios-bloqueados/conflictos?fecha=2026-05-01&hora_inicio=10:00&hora_fin=11:00"));
    expect(r.status).toBe(200);
    expect(await r.text()).toBe(sobre([conflicto], "Conflictos del bloqueo obtenidos"));
    expect(estado.conflictos).toHaveBeenCalledWith({ fecha: "2026-05-01", hora_inicio: "10:00", hora_fin: "11:00" });
  });
  it("keeps the availability response byte-stable", async () => {
    const r = await getDisponibilidad(new NextRequest("http://localhost/api/citas/disponibilidad?fecha=2026-05-01"));
    expect(r.status).toBe(200);
    expect(await r.text()).toBe(sobre(disponibilidad, "Disponibilidad obtenida"));
    expect(estado.disponibilidad).toHaveBeenCalledWith("2026-05-01");
  });
});
