import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CitaService } from "@/cita/application/use-cases/cita.service";

const estado = vi.hoisted(() => ({
  alertas: vi.fn(), disponibilidad: vi.fn(), listar: vi.fn(), crear: vi.fn(), confirmar: vi.fn(),
  getUser: vi.fn(), requireAdmin: vi.fn(),
}));
vi.mock("@/cita/application/use-cases/cita.service", () => ({
  CitaService: class {
    alertas(...a: Parameters<CitaService["alertas"]>) { return estado.alertas(...a); }
    disponibilidad(...a: Parameters<CitaService["disponibilidad"]>) { return estado.disponibilidad(...a); }
    listar(...a: Parameters<CitaService["listar"]>) { return estado.listar(...a); }
    crear(...a: Parameters<CitaService["crear"]>) { return estado.crear(...a); }
    confirmar(...a: Parameters<CitaService["confirmar"]>) { return estado.confirmar(...a); }
  },
}));
vi.mock("@/lib/auth/get-user", () => ({ getUser: estado.getUser }));
vi.mock("@/lib/auth/permissions", () => ({ requireAdmin: estado.requireAdmin }));

import { NextRequest } from "next/server";
import { GET as getAlertas } from "@/app/api/citas/alertas/route";
import { GET as getDisponibilidad } from "@/app/api/citas/disponibilidad/route";
import { GET as getCitas, POST as postCitas } from "@/app/api/citas/route";
import { POST as postConfirmar } from "@/app/api/citas/[id]/confirmar/route";

const cita = { id: 7, id_vehiculo: 1, fecha: "2026-05-01", hora: "10:00", descripcion: null, estado: "PROGRAMADA", duracion_minutos: 60, confirmada_en: null, created_at: "2026-04-30T10:00:00.000Z" };
const alertas = { horaPasando: 2, proximas: 3 }; const disponibilidad = { fecha: "2026-05-01", franjas: [{ hora: "09:00", disponible: true }, { hora: "10:00", disponible: false, motivo: "reservada" }] }; const paginado = { data: [cita], meta: { total: 1, limit: 50, offset: 0 }, canceladasAutomaticamente: 2 }; const sobre = (data: unknown, message: string) => `{"success":true,"data":${JSON.stringify(data)},"message":"${message}"}`;

beforeEach(() => {
  vi.clearAllMocks();
  estado.getUser.mockResolvedValue({ userId: "a", email: "a@x.com", role: "ADMIN" });
  estado.requireAdmin.mockResolvedValue(undefined);
  estado.alertas.mockResolvedValue(alertas);
  estado.disponibilidad.mockResolvedValue(disponibilidad);
  estado.listar.mockResolvedValue({ data: [cita], total: 1, canceladasAutomaticamente: 2 });
  estado.crear.mockResolvedValue(cita);
  estado.confirmar.mockResolvedValue(cita);
});

describe("cita wire snapshot", () => {
  it("keeps alert counters byte-stable", async () => {
    const r = await getAlertas(new NextRequest("http://localhost/api/citas/alertas"));
    expect(r.status).toBe(200); expect(await r.text()).toBe(sobre(alertas, "Alertas de citas obtenidas"));
    expect(estado.alertas).toHaveBeenCalledWith();
  });
  it("keeps availability byte-stable", async () => {
    const r = await getDisponibilidad(new NextRequest("http://localhost/api/citas/disponibilidad?fecha=2026-05-01"));
    expect(r.status).toBe(200); expect(await r.text()).toBe(sobre(disponibilidad, "Disponibilidad obtenida"));
    expect(estado.disponibilidad).toHaveBeenCalledWith("2026-05-01");
  });
  it("keeps the list and automatic-cancellation count byte-stable", async () => {
    const r = await getCitas(new NextRequest("http://localhost/api/citas"));
    expect(r.status).toBe(200); expect(await r.text()).toBe(sobre(paginado, "Citas obtenidas"));
    expect(estado.listar).toHaveBeenCalledWith({ from: 0, to: 49, limit: 50, offset: 0 }, undefined, undefined, undefined);
  });
  it("keeps creation byte-stable", async () => {
    const input = { id_vehiculo: 1, fecha: "2026-05-01", hora: "10:00" };
    const r = await postCitas(new NextRequest("http://localhost/api/citas", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) }));
    expect(r.status).toBe(201); expect(await r.text()).toBe(sobre(cita, "Cita creada"));
    expect(estado.crear).toHaveBeenCalledWith({ ...input, estado: "PROGRAMADA" });
  });
  it("keeps confirmation byte-stable", async () => {
    const r = await postConfirmar(new NextRequest("http://localhost/api/citas/7/confirmar", { method: "POST" }), { params: { id: "7" } });
    expect(r.status).toBe(200); expect(await r.text()).toBe(sobre(cita, "Cita confirmada"));
    expect(estado.confirmar).toHaveBeenCalledWith(7);
  });
});
