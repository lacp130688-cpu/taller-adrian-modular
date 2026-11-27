import { describe, expect, it, vi } from "vitest";
import { CerrarOrdenServicio, CrearOrdenServicio, ListarConsumosServicio, ListarOrdenesServicio } from "@/servicio/application/use-cases/ordenes-servicio";
import type { ConsumoConRepuestoFila, OrdenServicioFila } from "@/servicio/domain/entities/servicio";
import type { ServicioRepositoryPort } from "@/servicio/domain/ports/servicio";
import { SupabaseServicioRepository } from "@/servicio/infrastructure/repositories/supabase-servicio.adapter";
const orden: OrdenServicioFila = { id: 1, id_vehiculo: 1, id_cita: 5, descripcion: null, mano_obra: 100, tiempo_trabajo: 2, fecha: "2026-05-01", created_at: "2026-04-30T00:00:00Z", concluido_at: null, concluido_por: null };
const otra = { ...orden, id: 2, id_vehiculo: 3, id_cita: null, mano_obra: 0 };
const consumo: ConsumoConRepuestoFila = { id: 1, id_servicio: 1, id_repuesto: 10, cantidad: 2, precio_unitario: 50, created_at: "2026-05-01T00:00:00Z", repuesto_nombre: "Filtro", repuesto_marca: null, repuesto_tamano: null, repuesto_modelo_aplica: null, repuesto_nro_parte: null, repuesto_unidad_medida: null };
const pagina = { data: [orden], total: 1 };
function doble() {
  return {
    listar: vi.fn().mockResolvedValue(pagina), obtenerPorId: vi.fn().mockResolvedValue(orden),
    crear: vi.fn().mockResolvedValue(orden), actualizar: vi.fn().mockResolvedValue(orden),
    eliminar: vi.fn().mockResolvedValue(true), obtenerConDetalles: vi.fn().mockResolvedValue(null),
    listarConsumos: vi.fn().mockResolvedValue([consumo]), crearConsumo: vi.fn().mockResolvedValue(consumo),
    actualizarConsumo: vi.fn().mockResolvedValue(consumo), eliminarConsumo: vi.fn().mockResolvedValue(true),
    obtenerConsumoPorId: vi.fn().mockResolvedValue(consumo),
    listarTiemposPorCitas: vi.fn().mockResolvedValue(new Map([[5, 2]])),
  } satisfies ServicioRepositoryPort;
}
describe("ServicioRepositoryPort contract", () => {
  it("creates orders through the adapter and the use case", async () => {
    const d = doble();
    const caso = new CrearOrdenServicio(new SupabaseServicioRepository(d));
    expect(await caso.ejecutar({ id_vehiculo: 1, mano_obra: 100 })).toEqual(orden);
    d.crear.mockResolvedValueOnce(otra);
    expect(await caso.ejecutar({ id_vehiculo: 3 })).toEqual(otra);
    expect(d.crear.mock.calls).toEqual([[{ id_vehiculo: 1, mano_obra: 100 }], [{ id_vehiculo: 3 }]]);
  });
  it("passes the lifecycle filter to the paged list", async () => {
    const d = doble();
    const caso = new ListarOrdenesServicio(new SupabaseServicioRepository(d));
    expect(await caso.ejecutar({ from: 0, to: 9 }, "pendiente")).toEqual(pagina);
    d.listar.mockResolvedValueOnce({ data: [otra], total: 1 });
    expect(await caso.ejecutar({ from: 10, to: 19 }, "concluida")).toEqual({ data: [otra], total: 1 });
    expect(d.listar.mock.calls).toEqual([[{ from: 0, to: 9 }, "pendiente"], [{ from: 10, to: 19 }, "concluida"]]);
  });
  it("reads consumption lines for costs and an empty history", async () => {
    const d = doble();
    const caso = new ListarConsumosServicio(new SupabaseServicioRepository(d));
    expect([await caso.porOrden(1), await caso.porOrden(2)]).toEqual([[consumo], [consumo]]);
    d.listarConsumos.mockResolvedValueOnce([]);
    expect(await caso.porOrden(2)).toEqual([]);
    expect(d.listarConsumos.mock.calls).toEqual([[1], [2], [2]]);
  });
  it("closes with server-side fields and reports a vanished row", async () => {
    const d = doble();
    const caso = new CerrarOrdenServicio(new SupabaseServicioRepository(d));
    const cierre = { concluido_at: "2026-05-01T10:00:00Z", concluido_por: "admin@taller.com" };
    expect(await caso.ejecutar(1, cierre)).toEqual(orden);
    d.actualizar.mockResolvedValueOnce(null);
    expect(await caso.ejecutar(2, { concluido_at: null, concluido_por: null })).toBeNull();
    expect(d.actualizar.mock.calls).toEqual([[1, cierre], [2, { concluido_at: null, concluido_por: null }]]);
  });
  it("forwards appointment work times without a foreign use case", async () => {
    const d = doble();
    const adaptador = new SupabaseServicioRepository(d);
    expect(await adaptador.listarTiemposPorCitas([5])).toEqual(new Map([[5, 2]]));
    d.listarTiemposPorCitas.mockResolvedValueOnce(new Map());
    expect(await adaptador.listarTiemposPorCitas([])).toEqual(new Map());
    expect(d.listarTiemposPorCitas.mock.calls).toEqual([[[5]], [[]]]);
  });
});