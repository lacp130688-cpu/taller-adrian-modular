import { describe, expect, it, vi } from "vitest";
import { CancelarCitasVencidas, ConfirmarCita, ConsultarAlertas } from "@/cita/application/use-cases/agenda-citas";
import type { CitaRepositoryPort, LecturaBloqueosPort, LecturaServiciosPort, LecturaVehiculosPort, OrdenServicioPort } from "@/cita/domain/ports/cita";
import { SupabaseBloqueosParaCita, SupabaseCitaRepository, SupabaseServiciosParaCita, SupabaseVehiculosParaCita } from "@/cita/infrastructure/repositories/supabase-cita.adapter";
import { CitaService, type CitaPuerto } from "@/cita/application/use-cases/cita.service";
import type { CitaMecanicaRow } from "@/lib/supabase/types";

const cita: CitaMecanicaRow = { id: 7, id_vehiculo: 3, fecha: "2026-05-01", hora: "10:00", descripcion: "Frenos", estado: "PROGRAMADA", duracion_minutos: 60, confirmada_en: null, created_at: "2026-04-30T10:00:00.000Z" };
const otra: CitaMecanicaRow = { ...cita, id: 8, fecha: "2026-05-02", hora: "11:00" };
const cero = { from: 0, to: 9 };
const pagina = { data: [cita, otra], total: 2 };

function crearCitas() {
  return {
    listar: vi.fn().mockResolvedValue(pagina), cancelarVencidas: vi.fn().mockResolvedValue([cita]),
    obtenerPorId: vi.fn().mockResolvedValue(cita), crear: vi.fn().mockResolvedValue(cita),
    actualizar: vi.fn().mockResolvedValue(cita), cambiarEstado: vi.fn().mockResolvedValue(cita),
    confirmar: vi.fn().mockResolvedValue(cita), eliminar: vi.fn().mockResolvedValue(true),
    contar: vi.fn().mockResolvedValue(2), listarProgramadas: vi.fn().mockResolvedValue([cita, otra]),
    contarHasta: vi.fn().mockResolvedValue(7), listarActivasEnRango: vi.fn().mockResolvedValue([cita]),
    listarActivasEnRangoConVehiculo: vi.fn().mockResolvedValue([]), obtenerConVehiculo: vi.fn().mockResolvedValue(null),
  } satisfies CitaRepositoryPort;
}
function crearVehiculos() {
  return { obtenerPorId: vi.fn().mockResolvedValue({ id: 3, id_cliente: 1, placa: "ABC123" }), obtenerPorCliente: vi.fn().mockResolvedValue([]), idsPorPlacaParcial: vi.fn().mockResolvedValue([3]) } satisfies LecturaVehiculosPort;
}
function crearBloqueos() {
  return { listarPorFecha: vi.fn().mockResolvedValue([]), tieneBloqueoEn: vi.fn().mockResolvedValue(false) } satisfies LecturaBloqueosPort;
}
function crearServicios() {
  return { listarTiemposPorCitas: vi.fn().mockResolvedValue(new Map([[7, 2]])), obtenerPorCita: vi.fn().mockResolvedValue(null), crear: vi.fn().mockResolvedValue({ id: 1 }) } satisfies OrdenServicioPort;
}

describe("CitaRepositoryPort contract", () => {
  it("forwards the cancellation cutoff byte for byte", async () => {
    const doble = crearCitas();
    expect(await new SupabaseCitaRepository(doble).cancelarVencidas("2026-05-01", "09:00")).toEqual([cita]);
    expect(await new CancelarCitasVencidas(new SupabaseCitaRepository(doble)).ejecutar("2026-05-02", "08:30")).toEqual([cita]);
    expect(doble.cancelarVencidas).toHaveBeenNthCalledWith(1, "2026-05-01", "09:00"); expect(doble.cancelarVencidas).toHaveBeenNthCalledWith(2, "2026-05-02", "08:30");
  });
  it("lists a non-empty page and a different filter without coercion", async () => {
    const doble = crearCitas();
    const adaptador = new SupabaseCitaRepository(doble);
    expect(await adaptador.listar({ rango: cero, estado: "PROGRAMADA" })).toEqual(pagina);
    doble.listar.mockResolvedValueOnce({ data: [otra], total: 1 });
    expect(await adaptador.listar({ fecha: "2026-05-02" })).toEqual({ data: [otra], total: 1 });
    expect(doble.listar).toHaveBeenNthCalledWith(1, { rango: cero, estado: "PROGRAMADA" }); expect(doble.listar).toHaveBeenNthCalledWith(2, { fecha: "2026-05-02" });
  });
  it("reads planned appointments for the alert counters", async () => {
    const doble = crearCitas();
    expect(await new ConsultarAlertas(new SupabaseCitaRepository(doble)).programadas()).toEqual([cita, otra]);
    doble.listarProgramadas.mockResolvedValueOnce([otra]);
    expect(await new ConsultarAlertas(doble).programadas()).toEqual([otra]);
  });
  it("keeps confirmation idempotence at the port boundary", async () => {
    const doble = crearCitas();
    const caso = new ConfirmarCita(new SupabaseCitaRepository(doble));
    expect(await caso.ejecutar(7)).toEqual(cita);
    doble.confirmar.mockResolvedValueOnce(null);
    expect(await caso.ejecutar(8)).toBeNull();
    expect(doble.confirmar).toHaveBeenNthCalledWith(1, 7);
    expect(doble.confirmar).toHaveBeenNthCalledWith(2, 8);
  });
  it("delegates the three read views without a foreign use case", async () => {
    const vehiculos = crearVehiculos();
    const bloqueos = crearBloqueos();
    const servicios = crearServicios();
    const lectura: LecturaServiciosPort = servicios;
    expect(await new SupabaseVehiculosParaCita(vehiculos).idsPorPlacaParcial("ABC")).toEqual([3]);
    expect(await new SupabaseBloqueosParaCita(bloqueos).tieneBloqueoEn("2026-05-01", "09:00", "10:00")).toBe(false);
    expect(await lectura.listarTiemposPorCitas([7])).toEqual(new Map([[7, 2]]));
    expect(await new SupabaseServiciosParaCita(servicios).listarTiemposPorCitas([7])).toEqual(new Map([[7, 2]]));
  });
  it("keeps the auto-cancellation report on typed ports", async () => {
    const citas = crearCitas();
    const servicio = new CitaService(citas satisfies CitaPuerto, crearVehiculos(), crearBloqueos(), crearServicios());
    const paginaServicio = await servicio.listar({ from: 0, to: 9, limit: 10, offset: 0 }, undefined, "ABC");
    expect(paginaServicio.canceladasAutomaticamente).toBe(1);
    expect(paginaServicio.data).toEqual(pagina.data);
    expect(citas.listar).toHaveBeenCalledWith({ rango: cero, idsVehiculo: [3] });
  });
});
