import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import { ApiError } from "@/lib/errors/api-error";
import type { CitaRepository } from "@/cita/infrastructure/persistence/cita.repository";
import type { HorarioBloqueadoRepository } from "@/horario-bloqueado/infrastructure/persistence/horario-bloqueado.repository";
import type { ServicioRepository } from "@/servicio/infrastructure/persistence/servicio.repository";
import type { VehiculoRepository } from "@/vehiculo/infrastructure/persistence/vehiculo.repository";
import { CitaService, type BloqueosPuerto, type CitaPuerto, type ServiciosPuerto, type VehiculosPuerto } from "@/cita/application/use-cases/cita.service";
import { ahoraEnTaller } from "@/horario-bloqueado/application/use-cases/horario-bloqueado.service";
import type { CitaMecanicaRow } from "@/lib/supabase/types";

// ---------------------------------------------------------------------------
// Fakes injected through the constructor (same local-fake style as
// tests/services/cita-alertas.service.test.ts).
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
    cancelarVencidas: vi.fn().mockResolvedValue([]),
    contar: vi.fn().mockResolvedValue(0),
    ...over,
  };
}

function makeVehiculos(over: Partial<Record<keyof VehiculoRepository, Mock>> = {}) {
  return { obtenerPorId: vi.fn().mockResolvedValue({ id: 1, id_cliente: 1 }), ...over };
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

function build(cita: CitaMecanicaRow, escrita: CitaMecanicaRow = cita) {
  const citas = makeCitas({
    obtenerPorId: vi.fn().mockResolvedValue(cita),
    cambiarEstado: vi.fn().mockResolvedValue(escrita),
    actualizar: vi.fn().mockResolvedValue(escrita),
  });
  const vehiculos = makeVehiculos();
  const bloqueos = makeBloqueos();
  const servicios = makeServicios();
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

/** `YYYY-MM-DD` shifted `dias` days from the workshop-local date. */
function desplazar(iso: string, dias: number): string {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// Freezing a weekday morning keeps the slot checks deterministic: the date is
// never past, never Sunday and the 10:00 start is still ahead of the clock.
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-05-01T11:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

// ---------------------------------------------------------------------------

describe("CitaService: no se puede atender una cita con fecha futura", () => {
  it("rechaza cambiarEstado a ATENDIDA con 409 sin escribir ni crear la orden", async () => {
    const hoy = ahoraEnTaller().fecha;
    const manana = desplazar(hoy, 1);
    const { service, citas, servicios } = build(
      citaRow({ fecha: manana }),
      citaRow({ fecha: manana, estado: "ATENDIDA" })
    );

    const error = await caught(() => service.cambiarEstado(1, "ATENDIDA"));

    expect(error.statusCode).toBe(409);
    expect(error.code).toBe("CONFLICT");
    expect(error.message).toBe("No se puede atender una cita con fecha futura");
    expect(error.details.join(" ")).toContain(manana);
    expect(error.details.join(" ")).toContain(hoy);
    expect(citas.cambiarEstado).not.toHaveBeenCalled();
    expect(servicios.crear).not.toHaveBeenCalled();
  });

  it("permite atender en la fecha de hoy y crea la orden una vez", async () => {
    const hoy = ahoraEnTaller().fecha;
    const { service, citas, servicios } = build(
      citaRow({ fecha: hoy }),
      citaRow({ fecha: hoy, estado: "ATENDIDA" })
    );

    await service.cambiarEstado(1, "ATENDIDA");

    expect(citas.cambiarEstado).toHaveBeenCalledWith(1, "ATENDIDA");
    expect(servicios.obtenerPorCita).toHaveBeenCalledWith(1);
    expect(servicios.crear).toHaveBeenCalledTimes(1);
    expect(servicios.crear).toHaveBeenCalledWith(expect.objectContaining({ fecha: hoy }));
  });

  it("rechaza actualizar a ATENDIDA cuando la fecha guardada es futura", async () => {
    const hoy = ahoraEnTaller().fecha;
    const manana = desplazar(hoy, 1);
    const { service, citas, servicios } = build(
      citaRow({ fecha: manana }),
      citaRow({ fecha: manana, estado: "ATENDIDA" })
    );

    const error = await caught(() => service.actualizar(1, { estado: "ATENDIDA" }));

    expect(error.statusCode).toBe(409);
    expect(error.message).toBe("No se puede atender una cita con fecha futura");
    expect(citas.actualizar).not.toHaveBeenCalled();
    expect(servicios.crear).not.toHaveBeenCalled();
  });

  it("permite actualizar a ATENDIDA si el payload trae la fecha de hoy", async () => {
    const hoy = ahoraEnTaller().fecha;
    const manana = desplazar(hoy, 1);
    const { service, citas, servicios } = build(
      citaRow({ fecha: manana }),
      citaRow({ fecha: hoy, estado: "ATENDIDA" })
    );

    await service.actualizar(1, { estado: "ATENDIDA", fecha: hoy });

    expect(citas.actualizar).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ estado: "ATENDIDA", fecha: hoy })
    );
    expect(servicios.crear).toHaveBeenCalledTimes(1);
    expect(servicios.crear).toHaveBeenCalledWith(expect.objectContaining({ fecha: hoy }));
  });

  it("permite cancelar una cita futura: el guard solo aplica a ATENDIDA", async () => {
    const hoy = ahoraEnTaller().fecha;
    const manana = desplazar(hoy, 1);
    const { service, citas, servicios } = build(
      citaRow({ fecha: manana }),
      citaRow({ fecha: manana, estado: "CANCELADA" })
    );

    await service.cambiarEstado(1, "CANCELADA");

    expect(citas.cambiarEstado).toHaveBeenCalledWith(1, "CANCELADA");
    expect(servicios.crear).not.toHaveBeenCalled();
  });
});
