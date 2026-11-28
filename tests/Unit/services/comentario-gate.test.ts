import { beforeEach, describe, expect, it, vi } from "vitest";
const estado = vi.hoisted(() => ({
  citasAtendidas: 1,
  cliente: { nombres: "Ana", apellidos: "Perez" } as { nombres: string | null; apellidos: string | null } | null,
  fila: null as null | { id: number; id_cliente: number; calificacion: number; comentario: string; created_at: string },
  crear: vi.fn(), eliminar: vi.fn(), listar: vi.fn(),
}));
vi.mock("@/comentario/infrastructure/persistence/comentario.repository", () => ({
  ComentarioRepository: class {
    contarCitasAtendidasPorCliente() { return Promise.resolve(estado.citasAtendidas); }
    crear(data: unknown) { estado.crear(data); return Promise.resolve(estado.fila); }
    listarPublicos(filtro: unknown) { estado.listar(filtro); return Promise.resolve({ data: [], total: 0 }); }
    obtenerPorId() { return Promise.resolve(estado.fila); }
    eliminar(id: number) { estado.eliminar(id); return Promise.resolve(true); }
    contar() { return Promise.resolve(0); }
  },
}));
vi.mock("@/cliente/infrastructure/persistence/cliente.repository", () => ({
  ClienteRepository: class { obtenerPorId() { return Promise.resolve(estado.cliente); } },
}));
import { ComentarioService } from "@/comentario/application/use-cases/comentario.service";
import { SupabaseClienteRepository } from "@/cliente/infrastructure/repositories/supabase-cliente.repository";
import { SupabaseComentarioRepository } from "@/comentario/infrastructure/repositories/supabase-comentario.adapter";
beforeEach(() => {
  vi.clearAllMocks();
  estado.citasAtendidas = 1;
  estado.cliente = { nombres: "Ana", apellidos: "Perez" };
  estado.fila = { id: 8, id_cliente: 3, calificacion: 5, comentario: "Excelente servicio", created_at: "2026-05-01T00:00:00Z" };
});
describe("ComentarioService attended-appointment gate", () => {
  it("rejects a review before the second attended appointment", async () => {
    await expect(new ComentarioService(new SupabaseComentarioRepository(), new SupabaseClienteRepository()).crear(3, { calificacion: 5, comentario: "Excelente servicio" })).rejects.toMatchObject({
      statusCode: 403,
      message: "No puedes comentar todavía",
      details: ["Para dejar un comentario necesitas al menos 2 citas atendidas en el taller."],
    });
    expect(estado.crear).not.toHaveBeenCalled();
  });
  it("returns the public projection once the customer qualifies", async () => {
    estado.citasAtendidas = 2;
    estado.fila = { ...estado.fila!, calificacion: 4, comentario: "Muy buen taller" };
    expect(await new ComentarioService(new SupabaseComentarioRepository(), new SupabaseClienteRepository()).crear(3, { calificacion: 4, comentario: "Muy buen taller" })).toEqual({
      id: 8, calificacion: 4, comentario: "Muy buen taller", nombre_cliente: "Ana Perez", created_at: "2026-05-01T00:00:00Z",
    });
    expect(estado.crear).toHaveBeenCalledWith({ id_cliente: 3, calificacion: 4, comentario: "Muy buen taller" });
  });
  it("keeps the 404 when moderating a missing review", async () => {
    estado.fila = null;
    await expect(new ComentarioService(new SupabaseComentarioRepository(), new SupabaseClienteRepository()).eliminar(99)).rejects.toMatchObject({
      statusCode: 404, message: "Comentario no encontrado", details: ["No existe un comentario con el id 99."],
    });
    expect(estado.eliminar).not.toHaveBeenCalled();
  });
});
