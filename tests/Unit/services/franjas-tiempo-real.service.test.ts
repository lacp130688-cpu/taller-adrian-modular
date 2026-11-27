import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/errors/api-error";
import { CitaService, type BloqueosPuerto, type CitaPuerto, type ServiciosPuerto, type VehiculosPuerto } from "@/cita/application/use-cases/cita.service";
import { ahoraEnTaller } from "@/horario-bloqueado/application/use-cases/horario-bloqueado.service";
import type { CitaMecanicaRow } from "@/lib/supabase/types";

// ---------------------------------------------------------------------------
// Local fakes (same style as tests/services/cita-alertas.service.test.ts)
// ---------------------------------------------------------------------------

/** `YYYY-MM-DD` shifted `dias` days from the workshop-local date. */
function desplazar(iso: string, dias: number): string {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** A weekday inside the one-month booking window, far enough from "today". */
function fechaDePrueba(): string {
  const base = desplazar(ahoraEnTaller().fecha, 7);
  return new Date(`${base}T00:00:00.000Z`).getUTCDay() === 0 ? desplazar(base, 1) : base;
}

const FECHA = fechaDePrueba();

function minutos(hora: string): number {
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + m;
}

/** Half-open overlap, mirroring `lib/utils/horario.rangosSeSolapan`. */
function seSolapan(inicioA: number, finA: number, inicioB: number, finB: number): boolean {
  return inicioA < finB && inicioB < finA;
}

function citaRow(over: Partial<CitaMecanicaRow> = {}): CitaMecanicaRow {
  return {
    id: 1,
    id_vehiculo: 1,
    fecha: FECHA,
    hora: "10:00",
    descripcion: null,
    estado: "PROGRAMADA",
    duracion_minutos: 60,
    confirmada_en: null,
    created_at: "2026-04-30T10:00:00.000Z",
    ...over,
  };
}

function build(
  activas: CitaMecanicaRow[],
  tiempos: Map<number, number> = new Map(),
  conMetodoTiempos = true
) {
  // The real repository fetches the whole day and filters in memory, so the
  // fake must do the same: otherwise its own cita duration would already block
  // the extra hours and the extended check would never be exercised.
  const citas = {
    listarActivasEnRango: vi.fn(
      async (_fecha: string, horaInicio: string, horaFin: string, excluirCitaId?: number) =>
        activas.filter((cita) => {
          if (cita.id === excluirCitaId || cita.hora === null) return false;
          const inicio = minutos(cita.hora);
          return seSolapan(inicio, inicio + cita.duracion_minutos, minutos(horaInicio), minutos(horaFin));
        })
    ),
    cancelarVencidas: vi.fn().mockResolvedValue([]),
    obtenerPorId: vi.fn().mockResolvedValue(null),
    crear: vi.fn().mockResolvedValue(citaRow()),
    listar: vi.fn(), actualizar: vi.fn(), cambiarEstado: vi.fn(), confirmar: vi.fn(),
    eliminar: vi.fn(), contar: vi.fn(), listarProgramadas: vi.fn(), contarHasta: vi.fn(),
    listarActivasEnRangoConVehiculo: vi.fn(), obtenerConVehiculo: vi.fn(),
  };

  const bloqueos = {
    listarPorFecha: vi.fn().mockResolvedValue([]),
    tieneBloqueoEn: vi.fn().mockResolvedValue(false),
  };
  const vehiculos = {
    obtenerPorId: vi.fn().mockResolvedValue({ id: 1, id_cliente: 1 }),
    obtenerPorCliente: vi.fn(), idsPorPlacaParcial: vi.fn(),
  };
  const servicios = {
    listarTiemposPorCitas: vi.fn().mockResolvedValue(tiempos),
    obtenerPorCita: vi.fn(), crear: vi.fn(),
  };
  if (!conMetodoTiempos) Reflect.deleteProperty(servicios, "listarTiemposPorCitas");

  const service = new CitaService(
    citas as CitaPuerto,
    vehiculos as VehiculosPuerto,
    bloqueos as BloqueosPuerto,
    servicios as ServiciosPuerto
  );

  return { service, citas, bloqueos, vehiculos, servicios };
}

function estadoDe(franjas: { hora: string; disponible: boolean; motivo?: string }[], hora: string) {
  return franjas.find((franja) => franja.hora === hora);
}

async function capturar(fn: () => Promise<unknown>): Promise<ApiError> {
  try {
    await fn();
  } catch (error) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  throw new Error("Expected an ApiError to be thrown");
}

// ---------------------------------------------------------------------------

describe("disponibilidad: real work time from the service order", () => {
  it("marks the second and third hour unavailable for a 60-min cita whose order says 3h", async () => {
    const { service, servicios } = build(
      [citaRow({ id: 7, hora: "10:00", duracion_minutos: 60 })],
      new Map([[7, 3]])
    );

    const { franjas } = await service.disponibilidad(FECHA);

    expect(estadoDe(franjas, "11:00")).toEqual({ hora: "11:00", disponible: false, motivo: "reservada" });
    expect(estadoDe(franjas, "12:00")).toEqual({ hora: "12:00", disponible: false, motivo: "reservada" });
    // One bulk lookup for the day's active cita ids, not one query per slot.
    expect(servicios.listarTiemposPorCitas).toHaveBeenCalledWith([7]);
  });

  it("occupies exactly three hours and frees the fourth", async () => {
    const { service } = build(
      [citaRow({ id: 7, hora: "10:00", duracion_minutos: 60 })],
      new Map([[7, 3]])
    );

    const { franjas } = await service.disponibilidad(FECHA);

    expect(franjas.filter((franja) => franja.motivo === "reservada").map((franja) => franja.hora)).toEqual([
      "10:00",
      "11:00",
      "12:00",
    ]);
    expect(estadoDe(franjas, "09:00")?.disponible).toBe(true);
    expect(estadoDe(franjas, "13:00")).toEqual({ hora: "13:00", disponible: true });
  });

  it("keeps the booked hour only when the order has zero time or no order at all", async () => {
    const activas = [citaRow({ id: 8, hora: "10:00" })];

    // tiempo_trabajo = 0 is filtered out by the repository, so the map is empty.
    const conCero = build(activas, new Map());
    const franjasCero = (await conCero.service.disponibilidad(FECHA)).franjas;
    expect(estadoDe(franjasCero, "10:00")?.motivo).toBe("reservada");
    expect(estadoDe(franjasCero, "11:00")?.disponible).toBe(true);

    // An injected double without the new method must degrade to the old rule.
    const sinServicio = build(activas, new Map(), false);
    const franjasSinOrden = (await sinServicio.service.disponibilidad(FECHA)).franjas;
    expect(estadoDe(franjasSinOrden, "10:00")?.motivo).toBe("reservada");
    expect(estadoDe(franjasSinOrden, "11:00")?.disponible).toBe(true);
  });

  it("keeps the appointment duration when the order's real time is shorter", async () => {
    const { service } = build(
      [citaRow({ id: 9, hora: "10:00", duracion_minutos: 120 })],
      new Map([[9, 1]])
    );

    const { franjas } = await service.disponibilidad(FECHA);

    expect(estadoDe(franjas, "10:00")?.motivo).toBe("reservada");
    expect(estadoDe(franjas, "11:00")?.motivo).toBe("reservada");
    expect(estadoDe(franjas, "12:00")?.disponible).toBe(true);
  });
});

describe("crear: real work time blocks new appointments", () => {
  it("rejects a booking inside the extra hours with the same 409 HORARIO_OCUPADO", async () => {
    const { service, citas, bloqueos } = build(
      [citaRow({ id: 7, hora: "10:00", duracion_minutos: 60 })],
      new Map([[7, 3]])
    );

    const error = await capturar(() => service.crear({ id_vehiculo: 1, fecha: FECHA, hora: "12:00" }));

    expect(error.statusCode).toBe(409);
    expect(error.code).toBe("HORARIO_OCUPADO");
    expect(error.details[0]).toContain("Cita #7");
    // The repository's own 60-min filter sees no conflict for [12:00, 13:00):
    // it is the extended real-time check that rejects the booking.
    expect(await citas.listarActivasEnRango.mock.results[0].value).toEqual([]);
    expect(bloqueos.tieneBloqueoEn).not.toHaveBeenCalled();
  });

  it("does not reject the first hour after the real time ends", async () => {
    const { service, citas } = build(
      [citaRow({ id: 7, hora: "10:00", duracion_minutos: 60 })],
      new Map([[7, 3]])
    );

    await service.crear({ id_vehiculo: 1, fecha: FECHA, hora: "13:00" });

    expect(citas.crear).toHaveBeenCalledOnce();
  });
});
