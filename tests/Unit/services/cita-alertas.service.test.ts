import { describe, expect, it, vi } from "vitest";

import { CitaService, type BloqueosPuerto, type CitaPuerto, type ServiciosPuerto, type VehiculosPuerto } from "@/cita/application/use-cases/cita.service";
import { ahoraEnTaller } from "@/horario-bloqueado/application/use-cases/horario-bloqueado.service";
import type { CitaMecanicaRow } from "@/lib/supabase/types";

// ---------------------------------------------------------------------------
// Fakes (same style as tests/services/servicio-fecha-futura.test.ts)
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

function makeCitas(over: Record<string, unknown> = {}) {
  return {
    listar: vi.fn().mockResolvedValue({ data: [], total: 0 }),
    contar: vi.fn().mockResolvedValue(0),
    cancelarVencidas: vi.fn().mockResolvedValue([]),
    listarProgramadas: vi.fn().mockResolvedValue([]),
    obtenerPorId: vi.fn(), crear: vi.fn(), actualizar: vi.fn(), cambiarEstado: vi.fn(),
    confirmar: vi.fn(), eliminar: vi.fn(), contarHasta: vi.fn(),
    listarActivasEnRango: vi.fn(), listarActivasEnRangoConVehiculo: vi.fn(),
    obtenerConVehiculo: vi.fn(),
    ...over,
  };
}

function build(programadas: CitaMecanicaRow[]) {
  const citas = makeCitas({ listarProgramadas: vi.fn().mockResolvedValue(programadas) });
  const service = new CitaService(
    citas as CitaPuerto,
    {} as VehiculosPuerto,
    {} as BloqueosPuerto,
    {} as ServiciosPuerto
  );

  return { service, citas };
}

/** `YYYY-MM-DD` shifted `dias` days from the workshop-local date. */
function desplazar(iso: string, dias: number): string {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Scheduled `minutos` from now, on the workshop clock, crossing dates as needed. */
function citaEn(minutos: number, over: Partial<CitaMecanicaRow> = {}): CitaMecanicaRow {
  const ahora = ahoraEnTaller();
  const total = ahora.minutos + minutos;
  const dias = Math.floor(total / 1440);
  const resto = ((total % 1440) + 1440) % 1440;
  const hora = `${String(Math.floor(resto / 60)).padStart(2, "0")}:${String(resto % 60).padStart(2, "0")}`;

  return citaRow({ fecha: desplazar(ahora.fecha, dias), hora, ...over });
}

// ---------------------------------------------------------------------------

describe("CitaService.alertas: global counters", () => {
  it("counts a start inside the one-hour grace period and sweeps first", async () => {
    const { service, citas } = build([citaEn(-30)]);

    expect(await service.alertas()).toEqual({ horaPasando: 1, proximas: 0 });
    expect(citas.cancelarVencidas).toHaveBeenCalledOnce();
  });

  it("does not count a start older than the grace period", async () => {
    const { service } = build([citaEn(-70)]);

    expect(await service.alertas()).toEqual({ horaPasando: 0, proximas: 0 });
  });

  it("counts a start within the next 24 hours", async () => {
    const { service } = build([citaEn(60)]);

    expect(await service.alertas()).toEqual({ horaPasando: 0, proximas: 1 });
  });

  it("does not count a start further than 24 hours away", async () => {
    const { service } = build([citaEn(25 * 60)]);

    expect(await service.alertas()).toEqual({ horaPasando: 0, proximas: 0 });
  });

  it("ignores attended and cancelled appointments even if the fake returns them", async () => {
    const { service } = build([
      citaEn(-30, { id: 2, estado: "ATENDIDA" }),
      citaEn(60, { id: 3, estado: "CANCELADA" }),
    ]);

    expect(await service.alertas()).toEqual({ horaPasando: 0, proximas: 0 });
  });
});
