import { describe, expect, it, vi } from "vitest";
import { LeerComentarios, ModerarComentario, PublicarComentario } from "@/comentario/application/use-cases/publicar-comentario";
import type { ComentarioFila, ComentarioInsert, ComentarioRow } from "@/comentario/domain/entities/comentario";
import type { ComentarioRepositoryPort, LecturaCitasAtendidasPort } from "@/comentario/domain/ports/comentario";
import { SupabaseComentarioRepository } from "@/comentario/infrastructure/repositories/supabase-comentario.adapter";

const fila: ComentarioRow = { id: 8, id_cliente: 3, calificacion: 5, comentario: "Excelente servicio", created_at: "2026-05-01T00:00:00Z" };
const publica: ComentarioFila = { ...fila, nombre_cliente: "Ana Perez" };
const otra = { ...fila, id: 9, calificacion: 4, comentario: "Muy bueno" };
function doble(citasAtendidas = 2) {
  return {
    listarPublicos: vi.fn().mockResolvedValue({ data: [publica], total: 1 }),
    contar: vi.fn().mockResolvedValue(1),
    obtenerPorId: vi.fn().mockResolvedValue(fila),
    crear: vi.fn().mockResolvedValue(fila),
    eliminar: vi.fn().mockResolvedValue(true),
    contarCitasAtendidasPorCliente: vi.fn().mockResolvedValue(citasAtendidas),
  } satisfies ComentarioRepositoryPort;
}
describe("ComentarioRepositoryPort contract", () => {
  it("publishes through the adapter with the attendance count", async () => {
    const d = doble(1);
    const caso = new PublicarComentario(new SupabaseComentarioRepository(d), d satisfies LecturaCitasAtendidasPort);
    expect(await caso.contarCitasAtendidas(3)).toBe(1);
    const datos: ComentarioInsert = { id_cliente: 3, calificacion: 5, comentario: "Excelente servicio" };
    expect(await caso.insertar(datos)).toEqual(fila);
    d.contarCitasAtendidasPorCliente.mockResolvedValueOnce(5);
    d.crear.mockResolvedValueOnce(otra);
    expect(await caso.contarCitasAtendidas(9)).toBe(5);
    expect(await caso.insertar({ id_cliente: 9, calificacion: 4, comentario: "Muy bueno" })).toEqual(otra);
    expect(d.contarCitasAtendidasPorCliente.mock.calls).toEqual([[3], [9]]);
    expect(d.crear.mock.calls).toEqual([[datos], [{ id_cliente: 9, calificacion: 4, comentario: "Muy bueno" }]]);
  });
  it("lists and reads through the adapter and the read use case", async () => {
    const d = doble();
    const caso = new LeerComentarios(new SupabaseComentarioRepository(d));
    expect(await caso.listar({ from: 0, to: 9 })).toEqual({ data: [publica], total: 1 });
    d.listarPublicos.mockResolvedValueOnce({ data: [], total: 7 });
    expect(await caso.listar({ from: 20, to: 29 })).toEqual({ data: [], total: 7 });
    expect(d.listarPublicos.mock.calls).toEqual([[{ rango: { from: 0, to: 9 } }], [{ rango: { from: 20, to: 29 } }]]);
    expect(await caso.obtener(8)).toEqual(fila);
    d.obtenerPorId.mockResolvedValueOnce(null);
    expect(await caso.obtener(99)).toBeNull();
    expect(d.obtenerPorId.mock.calls).toEqual([[8], [99]]);
  });
  it("moderates by deleting through the adapter", async () => {
    const d = doble();
    const caso = new ModerarComentario(new SupabaseComentarioRepository(d));
    expect(await caso.eliminar(8)).toBe(true);
    d.eliminar.mockResolvedValueOnce(false);
    expect(await caso.eliminar(99)).toBe(false);
    expect(d.eliminar.mock.calls).toEqual([[8], [99]]);
  });
});
