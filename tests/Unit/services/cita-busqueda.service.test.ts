import { describe, expect, it, vi, type Mock } from "vitest";

import { CitaService, type BloqueosPuerto, type CitaPuerto, type ServiciosPuerto, type VehiculosPuerto } from "@/cita/application/use-cases/cita.service";
import type { CitaRepository } from "@/cita/infrastructure/persistence/cita.repository";
import type { HorarioBloqueadoRepository } from "@/horario-bloqueado/infrastructure/persistence/horario-bloqueado.repository";
import type { ServicioRepository } from "@/servicio/infrastructure/persistence/servicio.repository";
import type { VehiculoRepository } from "@/vehiculo/infrastructure/persistence/vehiculo.repository";

// ---------------------------------------------------------------------------
// Fakes: the service takes its repositories by constructor, so plain objects
// are injected instead of mocking modules.
// ---------------------------------------------------------------------------

function makeCitas(over: Partial<Record<keyof CitaRepository, Mock>> = {}) {
  return {
    listar: vi.fn().mockResolvedValue({ data: [], total: 0 }),
    obtenerPorId: vi.fn().mockResolvedValue(null),
    listarActivasEnRango: vi.fn().mockResolvedValue([]),
    crear: vi.fn(),
    actualizar: vi.fn(),
    cambiarEstado: vi.fn(),
    eliminar: vi.fn().mockResolvedValue(true),
    obtenerConVehiculo: vi.fn(),
    contar: vi.fn().mockResolvedValue(0),
    cancelarVencidas: vi.fn().mockResolvedValue([]),
    ...over,
  };
}

function makeVehiculos(over: Partial<Record<keyof VehiculoRepository, Mock>> = {}) {
  return {
    obtenerPorId: vi.fn().mockResolvedValue({ id: 1, id_cliente: 1 }),
    obtenerPorCliente: vi.fn().mockResolvedValue([]),
    idsPorPlacaParcial: vi.fn().mockResolvedValue([]),
    ...over,
  };
}

function makeBloqueos(over: Partial<Record<keyof HorarioBloqueadoRepository, Mock>> = {}) {
  return {
    tieneBloqueoEn: vi.fn().mockResolvedValue(false),
    listarPorFecha: vi.fn().mockResolvedValue([]),
    ...over,
  };
}

function makeServicios(over: Partial<Record<keyof ServicioRepository, Mock>> = {}) {
  return {
    crear: vi.fn().mockResolvedValue({ id: 1 }),
    obtenerPorIdCita: vi.fn().mockResolvedValue(null),
    ...over,
  };
}

function build(over: {
  citas?: Partial<Record<keyof CitaRepository, Mock>>;
  vehiculos?: Partial<Record<keyof VehiculoRepository, Mock>>;
  bloqueos?: Partial<Record<keyof HorarioBloqueadoRepository, Mock>>;
  servicios?: Partial<Record<keyof ServicioRepository, Mock>>;
} = {}) {
  const citas = makeCitas(over.citas);
  const vehiculos = makeVehiculos(over.vehiculos);
  const bloqueos = makeBloqueos(over.bloqueos);
  const servicios = makeServicios(over.servicios);

  const service = new CitaService(
    citas as CitaPuerto,
    vehiculos as VehiculosPuerto,
    bloqueos as BloqueosPuerto,
    servicios as ServiciosPuerto
  );

  return { service, citas, vehiculos, bloqueos, servicios };
}

const paginacion = { from: 0, to: 49, limit: 50, offset: 0 };

// ---------------------------------------------------------------------------

describe("CitaService.listar (busqueda)", () => {
  it("forwards estado, fecha and pagination with no plate filter when buscar is absent", async () => {
    const { service, citas, vehiculos } = build();

    await service.listar(paginacion, "PROGRAMADA", undefined, "2026-05-01");

    expect(vehiculos.idsPorPlacaParcial).not.toHaveBeenCalled();
    expect(citas.listar).toHaveBeenCalledWith({
      rango: { from: 0, to: 49 },
      estado: "PROGRAMADA",
      fecha: "2026-05-01",
    });
  });

  it("resolves a plate fragment to vehicle ids and filters by them", async () => {
    const { service, citas, vehiculos } = build();
    vehiculos.idsPorPlacaParcial.mockResolvedValue([7, 9]);

    await service.listar(paginacion, undefined, "ABC", undefined);

    expect(vehiculos.idsPorPlacaParcial).toHaveBeenCalledWith("ABC");
    expect(citas.listar).toHaveBeenCalledWith({
      rango: { from: 0, to: 49 },
      idsVehiculo: [7, 9],
    });
  });

  it("passes an EMPTY id list through when no plate matches", async () => {
    // This is the important one: an empty match must reach the repository as an
    // empty array (which it answers without querying) and never be dropped,
    // because dropping it would return EVERY appointment for an unknown plate.
    const { service, citas, vehiculos } = build();
    vehiculos.idsPorPlacaParcial.mockResolvedValue([]);

    await service.listar(paginacion, undefined, "ZZZ", undefined);

    expect(citas.listar).toHaveBeenCalledWith({
      rango: { from: 0, to: 49 },
      idsVehiculo: [],
    });
  });

  it("treats a blank buscar as no filter at all", async () => {
    const { service, citas, vehiculos } = build();

    await service.listar(paginacion, undefined, "   ", undefined);

    expect(vehiculos.idsPorPlacaParcial).not.toHaveBeenCalled();
    expect(citas.listar).toHaveBeenCalledWith({ rango: { from: 0, to: 49 } });
  });

  it("combines plate, date and state in a single filter", async () => {
    const { service, citas, vehiculos } = build();
    vehiculos.idsPorPlacaParcial.mockResolvedValue([3]);

    await service.listar(paginacion, "ATENDIDA", "ABC", "2026-05-01");

    expect(citas.listar).toHaveBeenCalledWith({
      rango: { from: 0, to: 49 },
      estado: "ATENDIDA",
      idsVehiculo: [3],
      fecha: "2026-05-01",
    });
  });
});
