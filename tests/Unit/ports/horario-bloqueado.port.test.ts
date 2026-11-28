import { describe, expect, it, vi } from "vitest";

import { ConsultarBloqueos } from "@/horario-bloqueado/application/use-cases/consultar-bloqueos";
import type {
  HorarioBloqueadoRepositoryPort,
  LecturaBloqueosPort,
} from "@/horario-bloqueado/domain/ports/horario-bloqueado";
import { SupabaseHorarioBloqueadoRepository } from "@/horario-bloqueado/infrastructure/repositories/supabase-horario-bloqueado.adapter";
import type { CitaRepository } from "@/cita/infrastructure/persistence/cita.repository";
import type { HorarioBloqueadoRow } from "@/lib/supabase/types";
import {
  HorarioBloqueadoService,
  type HorarioBloqueadoPuerto,
} from "@/horario-bloqueado/application/use-cases/horario-bloqueado.service";

const fila: HorarioBloqueadoRow = {
  id: 1, fecha: "2026-05-01", hora_inicio: "09:00:00", hora_fin: "10:00:00", motivo: null,
  tipo: "ABASTECIMIENTO", recordatorio_minutos: 15, recordatorio_atendido_at: null,
  created_at: "2026-05-01T00:00:00.000Z",
};
const otra: HorarioBloqueadoRow = {
  ...fila, id: 2, fecha: "2026-06-01", hora_inicio: "11:00:00", hora_fin: "12:00:00",
  tipo: "GENERAL",
};
const pagina = { data: [fila], total: 2 };
const ahora = { fecha: "2026-05-01", minutos: 9 * 60 + 50 };

/** Compile-time contract: the double must expose every method the service uses. */
function crearBloqueos() {
  return {
    listar: vi.fn().mockResolvedValue(pagina),
    listarPorFecha: vi.fn().mockResolvedValue([fila]),
    obtenerPorId: vi.fn().mockResolvedValue(fila),
    crear: vi.fn().mockResolvedValue(fila),
    actualizar: vi.fn().mockResolvedValue(fila),
    marcarRecordatorioAtendido: vi.fn().mockResolvedValue(fila),
    eliminar: vi.fn().mockResolvedValue(true),
    tieneBloqueoEn: vi.fn().mockResolvedValue(false),
  } satisfies HorarioBloqueadoPuerto;
}
/** Read-only view: agenda rules must not depend on write operations. */
function crearLectura() {
  return {
    listarPorFecha: vi.fn().mockResolvedValue([fila]),
    tieneBloqueoEn: vi.fn().mockResolvedValue(false),
  } satisfies LecturaBloqueosPort;
}

describe("HorarioBloqueadoPort contract", () => {
  it("reads one day's blocks through the adapter and the use case", async () => {
    const doble = crearBloqueos();
    const adaptador = new SupabaseHorarioBloqueadoRepository(
      doble
    ) satisfies HorarioBloqueadoRepositoryPort;
    const obtenido = await new ConsultarBloqueos(adaptador).porFecha("2026-05-01");
    expect(obtenido).toEqual(await doble.listarPorFecha("2026-05-01"));
    expect(doble.listarPorFecha).toHaveBeenCalledWith("2026-05-01");
  });

  it("reads a different day with a non-empty result through the same port", async () => {
    const doble = crearBloqueos();
    doble.listarPorFecha.mockResolvedValueOnce([otra]);
    const obtenido = await new ConsultarBloqueos(doble).porFecha("2026-06-01");
    expect(obtenido).toEqual([otra]);
    expect(doble.listarPorFecha).toHaveBeenCalledWith("2026-06-01");
  });

  it("reports half-open overlaps through the read view", async () => {
    const lectura = crearLectura();
    lectura.tieneBloqueoEn.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const casoDeUso = new ConsultarBloqueos(lectura);
    expect(await casoDeUso.solapa("2026-05-01", "09:30", "10:30")).toBe(true);
    expect(await casoDeUso.solapa("2026-05-02", "09:30", "10:30")).toBe(false);
    expect(lectura.tieneBloqueoEn).toHaveBeenNthCalledWith(1, "2026-05-01", "09:30", "10:30");
    expect(lectura.tieneBloqueoEn).toHaveBeenNthCalledWith(2, "2026-05-02", "09:30", "10:30");
  });

  it("keeps the abastecimiento reminder rule while reading through the port", async () => {
    const doble = crearBloqueos();
    const pendientes = await new HorarioBloqueadoService(doble, {} as CitaRepository)
      .recordatoriosAbastecimientoPendientes(ahora);
    expect(doble.listarPorFecha).toHaveBeenCalledWith("2026-05-01");
    expect(pendientes).toEqual([{
      id: 1, fecha: "2026-05-01", hora_inicio: "09:00:00", hora_fin: "10:00:00", motivo: null,
      recordatorio_minutos: 15, minutos_restantes: 10, vencido: false,
    }]);
  });

  it("still normalises the date in the service, not in the port", async () => {
    const doble = crearBloqueos();
    await expect(new HorarioBloqueadoService(doble, {} as CitaRepository).listarPorFecha("2026-02-30"))
      .rejects.toMatchObject({ statusCode: 400, message: "La fecha no es válida" });
    expect(doble.listarPorFecha).not.toHaveBeenCalled();
  });

  it("forwards writes, acknowledgement and delete without a coercion", async () => {
    const doble = crearBloqueos();
    const adaptador = new SupabaseHorarioBloqueadoRepository(doble);
    const datos = {
      fecha: "2026-05-01", hora_inicio: "09:00", hora_fin: "10:00",
      tipo: "ABASTECIMIENTO" as const, recordatorio_minutos: 15,
    };
    expect(await adaptador.crear(datos)).toEqual(fila);
    expect(await adaptador.marcarRecordatorioAtendido(1, "2026-05-01T09:55:00Z")).toEqual(fila);
    expect(await adaptador.eliminar(1)).toBe(true);
    expect(doble.crear).toHaveBeenCalledWith(datos);
    expect(doble.marcarRecordatorioAtendido).toHaveBeenCalledWith(1, "2026-05-01T09:55:00Z");
    expect(doble.eliminar).toHaveBeenCalledWith(1);
  });

  it("lists a page through the injected port", async () => {
    const doble = crearBloqueos();
    const leida = await new HorarioBloqueadoService(doble, {} as CitaRepository)
      .listar({ from: 0, to: 9, limit: 10, offset: 0 });
    expect(leida).toEqual(pagina);
    expect(doble.listar).toHaveBeenCalledWith({ rango: { from: 0, to: 9 } });
  });
});
