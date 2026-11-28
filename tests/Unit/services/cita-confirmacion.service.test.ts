import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import { ApiError } from "@/lib/errors/api-error";
import { CitaService, type BloqueosPuerto, type CitaPuerto, type ServiciosPuerto, type VehiculosPuerto } from "@/cita/application/use-cases/cita.service";
import type { CitaRepository } from "@/cita/infrastructure/persistence/cita.repository";
import type { HorarioBloqueadoRepository } from "@/horario-bloqueado/infrastructure/persistence/horario-bloqueado.repository";
import type { ServicioRepository } from "@/servicio/infrastructure/persistence/servicio.repository";
import type { VehiculoRepository } from "@/vehiculo/infrastructure/persistence/vehiculo.repository";
import type { CitaMecanicaInsert, CitaMecanicaRow } from "@/lib/supabase/types";
import { FRANJA_MINUTOS } from "@/lib/config/horario";

// ---------------------------------------------------------------------------
// Fakes: the service receives its repositories by constructor, so we inject
// plain objects instead of mocking modules (same style as the other cita tests).
// ---------------------------------------------------------------------------

function citaRow(over: Partial<CitaMecanicaRow> = {}): CitaMecanicaRow {
  return {
    id: 1,
    id_vehiculo: 1,
    fecha: "2026-05-01",
    hora: "10:00",
    descripcion: null,
    estado: "PROGRAMADA",
    duracion_minutos: 60,
    confirmada_en: null,
    created_at: "2026-04-30T10:00:00.000Z",
    ...over,
  };
}

function makeCitas(over: Partial<Record<keyof CitaRepository, Mock>> = {}) {
  return {
    listar: vi.fn().mockResolvedValue({ data: [], total: 0 }),
    obtenerPorId: vi.fn().mockResolvedValue(null),
    listarActivasEnRango: vi.fn().mockResolvedValue([]),
    crear: vi.fn(),
    actualizar: vi.fn(),
    cambiarEstado: vi.fn(),
    confirmar: vi.fn().mockResolvedValue(null),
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
    obtenerPorCita: vi.fn().mockResolvedValue(null),
    crear: vi.fn().mockResolvedValue({ id: 1 }),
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

async function caught(fn: () => Promise<unknown>): Promise<ApiError> {
  try {
    await fn();
  } catch (error) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  throw new Error("Expected an ApiError to be thrown");
}

/**
 * "Now" is 2026-05-01T11:00Z, i.e. 07:00 in Bolivia (UTC-4), and 2026-05-01 is
 * a Friday. Every fixture below is relative to that instant so the 24-hour
 * boundary is exercised deterministically instead of depending on the day the
 * suite runs.
 */
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-05-01T11:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

// ---------------------------------------------------------------------------

describe("CitaService.crear: confirmacion automatica", () => {
  it("leaves confirmada_en null when the appointment is more than 24 h ahead", async () => {
    // Friday 07:00 -> Monday 10:00 = 75 h of lead time.
    const { service, citas } = build();
    citas.crear.mockResolvedValue(citaRow({ fecha: "2026-05-04" }));

    await service.crear({ id_vehiculo: 1, fecha: "2026-05-04", hora: "10:00" });

    expect(citas.crear).toHaveBeenCalledWith(
      expect.objectContaining({ confirmada_en: null })
    );
  });

  it("confirms on creation when the appointment is 24 h ahead or less", async () => {
    // Friday 07:00 -> Friday 17:00 = 10 h of lead time.
    const { service, citas } = build();
    citas.crear.mockResolvedValue(citaRow({ hora: "17:00", confirmada_en: "2026-05-01T11:00:00.000Z" }));

    await service.crear({ id_vehiculo: 1, fecha: "2026-05-01", hora: "17:00" });

    const insert = citas.crear.mock.calls[0][0] as CitaMecanicaInsert;

    expect(insert.confirmada_en).toEqual(expect.any(String));
    expect(Number.isNaN(Date.parse(insert.confirmada_en as string))).toBe(false);
    expect(insert.duracion_minutos).toBe(FRANJA_MINUTOS);
  });
});

describe("CitaService.confirmar", () => {
  it("stamps the timestamp on a pending PROGRAMADA appointment", async () => {
    const { service, citas } = build();
    citas.obtenerPorId.mockResolvedValue(citaRow({ confirmada_en: null }));
    citas.confirmar.mockResolvedValue(citaRow({ confirmada_en: "2026-05-01T11:05:00.000Z" }));

    const result = await service.confirmar(1);

    expect(result.confirmada_en).toBe("2026-05-01T11:05:00.000Z");
    expect(citas.confirmar).toHaveBeenCalledWith(1);
  });

  it("is idempotent: an already confirmed row is returned untouched", async () => {
    const { service, citas } = build();
    const confirmada = citaRow({ confirmada_en: "2026-05-01T09:00:00.000Z" });
    citas.obtenerPorId.mockResolvedValue(confirmada);

    const result = await service.confirmar(1);

    expect(result).toEqual(confirmada);
    expect(citas.confirmar).not.toHaveBeenCalled();
  });

  it("rejects a cancelled appointment with 409 CITA_CANCELADA", async () => {
    const { service, citas } = build();
    citas.obtenerPorId.mockResolvedValue(citaRow({ estado: "CANCELADA" }));

    const error = await caught(() => service.confirmar(1));

    expect(error.statusCode).toBe(409);
    expect(error.code).toBe("CITA_CANCELADA");
    expect(citas.confirmar).not.toHaveBeenCalled();
  });

  it("rejects an attended appointment with 409 CITA_YA_ATENDIDA", async () => {
    const { service, citas } = build();
    citas.obtenerPorId.mockResolvedValue(citaRow({ estado: "ATENDIDA" }));

    const error = await caught(() => service.confirmar(1));

    expect(error.statusCode).toBe(409);
    expect(error.code).toBe("CITA_YA_ATENDIDA");
  });

  it("404s when the appointment does not exist", async () => {
    const { service, citas } = build();

    const error = await caught(() => service.confirmar(99));

    expect(error.statusCode).toBe(404);
    expect(citas.confirmar).not.toHaveBeenCalled();
  });
});

describe("CitaService.confirmarDeCliente", () => {
  it("hides someone else's appointment behind the same 404 and never confirms it", async () => {
    const { service, citas, vehiculos } = build();
    citas.obtenerPorId.mockResolvedValue(citaRow());
    vehiculos.obtenerPorId.mockResolvedValue({ id: 1, id_cliente: 999 });

    const error = await caught(() => service.confirmarDeCliente(1, 1));

    expect(error.statusCode).toBe(404);
    expect(error.message).toBe("Cita no encontrada");
    expect(citas.confirmar).not.toHaveBeenCalled();
  });
});
