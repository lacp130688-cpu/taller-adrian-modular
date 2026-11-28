import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ServicioService } from "@/servicio/application/use-cases/servicio.service";
/** Byte-level approval of the service envelopes before and after the port change. */
const estado = vi.hoisted(() => ({
  getUser: vi.fn(), requireAdmin: vi.fn(), listar: vi.fn(), crear: vi.fn(),
  costo: vi.fn(), consumos: vi.fn(), concluir: vi.fn(),
}));
vi.mock("@/servicio/application/use-cases/servicio.service", () => ({
  ServicioService: class {
    listar(...a: Parameters<ServicioService["listar"]>) { return estado.listar(...a); }
    crear(...a: Parameters<ServicioService["crear"]>) { return estado.crear(...a); }
    calcularCosto(...a: Parameters<ServicioService["calcularCosto"]>) { return estado.costo(...a); }
    listarConsumos(...a: Parameters<ServicioService["listarConsumos"]>) { return estado.consumos(...a); }
    concluir(...a: Parameters<ServicioService["concluir"]>) { return estado.concluir(...a); }
  },
}));
vi.mock("@/lib/auth/get-user", () => ({ getUser: estado.getUser }));
vi.mock("@/lib/auth/permissions", () => ({ requireAdmin: estado.requireAdmin }));
import { NextRequest } from "next/server";
import { GET as getServicios, POST as postServicios } from "@/app/api/servicios/route";
import { GET as getCosto } from "@/app/api/servicios/[id]/costo/route";
import { GET as getConsumos } from "@/app/api/servicios/[id]/consumos/route";
import { POST as postConcluir } from "@/app/api/servicios/[id]/concluir/route";
const orden = { id: 1, id_vehiculo: 1, id_cita: null, descripcion: null, mano_obra: 100, tiempo_trabajo: 2, fecha: null, created_at: "2026-05-01T00:00:00Z", concluido_at: null, concluido_por: null };
const consumo = { id: 3, id_servicio: 1, id_repuesto: 10, cantidad: 2, precio_unitario: 50, created_at: "2026-05-01T00:00:00Z", repuesto_nombre: "Filtro", repuesto_marca: null, repuesto_tamano: null, repuesto_modelo_aplica: null, repuesto_nro_parte: null, repuesto_unidad_medida: null };
const costo = { id_servicio: 1, mano_obra: 100, total_materiales: 100, precio_unitario_promedio: 50, total_servicio: 200 };
const admin = { userId: "a", email: "a@x.com", role: "ADMIN" };
const sobre = (data: unknown, message: string) => `{"success":true,"data":${JSON.stringify(data)},"message":"${message}"}`;
const req = (url: string, init?: ConstructorParameters<typeof NextRequest>[1]) => new NextRequest(`http://localhost${url}`, init);
beforeEach(() => {
  vi.clearAllMocks();
  estado.getUser.mockResolvedValue(admin);
  estado.requireAdmin.mockResolvedValue(undefined);
  estado.listar.mockResolvedValue({ data: [orden], total: 1 });
  estado.crear.mockResolvedValue(orden);
  estado.costo.mockResolvedValue(costo);
  estado.consumos.mockResolvedValue([consumo]);
  estado.concluir.mockResolvedValue(orden);
});
describe("servicio wire snapshot", () => {
  it.each([
    ["list", () => getServicios(req("/api/servicios?estado=pendiente")), 200, sobre({ data: [orden], meta: { total: 1, limit: 50, offset: 0 } }, "Servicios obtenidos"), () => expect(estado.listar).toHaveBeenCalledWith({ from: 0, to: 49, limit: 50, offset: 0 }, "pendiente")],
    ["create", () => postServicios(req("/api/servicios", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id_vehiculo: 1, mano_obra: 100 }) })), 201, sobre(orden, "Servicio creado"), () => expect(estado.crear).toHaveBeenCalledWith({ id_vehiculo: 1, mano_obra: 100, tiempo_trabajo: 0 })],
    ["cost", () => getCosto(req("/api/servicios/1/costo"), { params: { id: "1" } }), 200, sobre(costo, "Costo del servicio obtenido"), () => expect(estado.costo).toHaveBeenCalledWith(1)],
    ["consumptions", () => getConsumos(req("/api/servicios/1/consumos"), { params: { id: "1" } }), 200, sobre([consumo], "Consumos del servicio obtenidos"), () => expect(estado.consumos).toHaveBeenCalledWith(1)],
    ["closure", () => postConcluir(req("/api/servicios/1/concluir", { method: "POST" }), { params: { id: "1" } }), 200, sobre(orden, "Trabajo concluido"), () => expect(estado.concluir).toHaveBeenCalledWith(1, admin)],
  ] as const)("%s stays byte-stable", async (_nombre, handler, status, body, verificar) => {
    const r = await handler();
    expect([r.status, await r.text()]).toEqual([status, body]);
    verificar();
  });
});