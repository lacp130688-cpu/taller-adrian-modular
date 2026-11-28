import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ComentarioService } from "@/comentario/application/use-cases/comentario.service";
/** Byte-level approval of the review envelopes before and after the port change. */
const estado = vi.hoisted(() => ({
  listar: vi.fn(), crear: vi.fn(), eliminar: vi.fn(),
  getUser: vi.fn(), requireAdmin: vi.fn(), requireClienteId: vi.fn(),
}));
vi.mock("@/comentario/application/use-cases/comentario.service", () => ({
  ComentarioService: class {
    listarPublicos(...a: Parameters<ComentarioService["listarPublicos"]>) { return estado.listar(...a); }
    crear(...a: Parameters<ComentarioService["crear"]>) { return estado.crear(...a); }
    eliminar(...a: Parameters<ComentarioService["eliminar"]>) { return estado.eliminar(...a); }
  },
}));
vi.mock("@/lib/auth/get-user", () => ({ getUser: estado.getUser }));
vi.mock("@/lib/auth/permissions", () => ({ requireAdmin: estado.requireAdmin }));
vi.mock("@/lib/auth/own", () => ({ requireClienteId: estado.requireClienteId }));
import { NextRequest } from "next/server";
import { ApiError } from "@/lib/errors/api-error";
import { GET as getComentarios, POST as postComentarios } from "@/app/api/comentarios/route";
import { DELETE as deleteComentario } from "@/app/api/comentarios/[id]/route";
const publico = { id: 8, calificacion: 5, comentario: "Excelente servicio", nombre_cliente: "Ana Perez", created_at: "2026-05-01T00:00:00Z" };
const sobre = (data: unknown, message: string) => `{"success":true,"data":${JSON.stringify(data)},"message":"${message}"}`;
const req = (url: string, init?: ConstructorParameters<typeof NextRequest>[1]) => new NextRequest(`http://localhost${url}`, init);
beforeEach(() => {
  vi.clearAllMocks();
  estado.getUser.mockResolvedValue({ userId: "a", email: "a@x.com", role: "ADMIN" });
  estado.requireAdmin.mockResolvedValue(undefined);
  estado.requireClienteId.mockResolvedValue(7);
  estado.listar.mockResolvedValue({ data: [publico], total: 1 });
  estado.crear.mockResolvedValue(publico);
  estado.eliminar.mockResolvedValue(undefined);
});
describe("comentario wire snapshot", () => {
  it("keeps the public list byte-stable", async () => {
    const r = await getComentarios(req("/api/comentarios?limit=10&offset=0"));
    expect([r.status, await r.text()]).toEqual([200, sobre({ data: [publico], meta: { total: 1, limit: 10, offset: 0 } }, "Comentarios obtenidos")]);
    expect(estado.listar).toHaveBeenCalledWith({ from: 0, to: 9, limit: 10, offset: 0 });
  });
  it("keeps publication byte-stable", async () => {
    const r = await postComentarios(req("/api/comentarios", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ calificacion: 5, comentario: "Excelente servicio" }) }));
    expect([r.status, await r.text()]).toEqual([201, sobre(publico, "Comentario publicado")]);
    expect(estado.crear).toHaveBeenCalledWith(7, { calificacion: 5, comentario: "Excelente servicio" });
  });
  it("keeps the attended-appointment rejection byte-stable", async () => {
    const error = ApiError.forbidden("No puedes comentar todavía", ["Para dejar un comentario necesitas al menos 2 citas atendidas en el taller."]);
    estado.crear.mockRejectedValueOnce(error);
    const r = await postComentarios(req("/api/comentarios", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ calificacion: 5, comentario: "Excelente servicio" }) }));
    expect([r.status, await r.text()]).toEqual([403, JSON.stringify(error.toJSON())]);
  });
  it("keeps moderation as an empty 204 byte-stable", async () => {
    const r = await deleteComentario(req("/api/comentarios/8", { method: "DELETE" }), { params: { id: "8" } });
    expect([r.status, await r.text()]).toEqual([204, ""]);
    expect(estado.eliminar).toHaveBeenCalledWith(8);
    expect(estado.requireAdmin).toHaveBeenCalledTimes(1);
  });
});
