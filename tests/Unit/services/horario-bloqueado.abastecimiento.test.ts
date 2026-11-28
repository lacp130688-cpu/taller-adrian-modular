import { describe, expect, it, vi } from "vitest";

import {
  HorarioBloqueadoService,
  type AhoraTaller,
  type HorarioBloqueadoPuerto,
} from "@/horario-bloqueado/application/use-cases/horario-bloqueado.service";
import type { CitaRepository } from "@/cita/infrastructure/persistence/cita.repository";
import type {
  CitaMecanicaRow,
  ClienteRow,
  HorarioBloqueadoRow,
  VehiculoRow,
} from "@/lib/supabase/types";

// ---------------------------------------------------------------------------
// Fakes
// ---------------------------------------------------------------------------

function bloqueoRow(over: Partial<HorarioBloqueadoRow> = {}): HorarioBloqueadoRow {
  return {
    id: 1,
    fecha: "2026-05-01",
    hora_inicio: "09:00:00",
    hora_fin: "10:00:00",
    motivo: null,
    tipo: "ABASTECIMIENTO",
    recordatorio_minutos: 15,
    recordatorio_atendido_at: null,
    created_at: "2026-05-01T00:00:00Z",
    ...over,
  };
}

function makeRepo() {
  return {
    listarPorFecha: vi.fn().mockResolvedValue([]),
    listar: vi.fn(),
    obtenerPorId: vi.fn().mockResolvedValue(bloqueoRow()),
    crear: vi.fn(),
    actualizar: vi.fn(),
    marcarRecordatorioAtendido: vi.fn(),
    eliminar: vi.fn().mockResolvedValue(true),
    tieneBloqueoEn: vi.fn(),
  } satisfies HorarioBloqueadoPuerto;
}

function citaRow(over: Partial<CitaMecanicaRow> = {}): CitaMecanicaRow {
  return {
    id: 30,
    id_vehiculo: 2,
    fecha: "2026-05-01",
    hora: "10:00:00",
    descripcion: null,
    estado: "PROGRAMADA",
    duracion_minutos: 60,
    confirmada_en: null,
    created_at: "2026-05-01T00:00:00Z",
    ...over,
  };
}

function vehiculoRow(over: Partial<VehiculoRow> = {}): VehiculoRow {
  return {
    id: 2,
    id_cliente: 7,
    placa: "ABC123",
    marca: "Toyota",
    modelo: "Corolla",
    anio: 2015,
    color: "Gris",
    foto_url: null,
    created_at: "2026-05-01T00:00:00Z",
    ...over,
  };
}

function clienteRow(over: Partial<ClienteRow> = {}): ClienteRow {
  return {
    id: 7,
    nombres: "Ana",
    apellidos: "Perez",
    telefono: null,
    email: null,
    direccion: null,
    auth_uid: null,
    rango: null,
    created_at: "2026-05-01T00:00:00Z",
    ...over,
  };
}

function makeCitas() {
  return {
    listar: vi.fn(),
    cancelarVencidas: vi.fn(),
    obtenerPorId: vi.fn(),
    crear: vi.fn(),
    actualizar: vi.fn(),
    cambiarEstado: vi.fn(),
    confirmar: vi.fn(),
    eliminar: vi.fn(),
    contar: vi.fn(),
    listarProgramadas: vi.fn(),
    contarHasta: vi.fn(),
    listarActivasEnRango: vi.fn(),
    listarActivasEnRangoConVehiculo: vi.fn().mockResolvedValue([]),
    obtenerConVehiculo: vi.fn(),
  } satisfies CitaRepository;
}

function build(repo = makeRepo(), citas = makeCitas()) {
  const service = new HorarioBloqueadoService(repo, citas);

  return { service, repo, citas };
}

/** Clock helper: `HH:MM` is easier to read than `9 * 60 + 50` in every test. */
function ahora(fecha: string, hora: string): AhoraTaller {
  const [h, m] = hora.split(":").map(Number);

  return { fecha, minutos: h * 60 + m };
}

// ---------------------------------------------------------------------------
// recordatoriosAbastecimientoPendientes
// ---------------------------------------------------------------------------

describe("HorarioBloqueadoService.recordatoriosAbastecimientoPendientes", () => {
  it("queries the blocks of the workshop's current day", async () => {
    const { service, repo } = build();

    await service.recordatoriosAbastecimientoPendientes(ahora("2026-05-01", "09:50"));

    expect(repo.listarPorFecha).toHaveBeenCalledWith("2026-05-01");
  });

  it("returns the block once it enters the warning window", async () => {
    const { service, repo } = build();
    repo.listarPorFecha.mockResolvedValue([bloqueoRow()]);

    const pendientes = await service.recordatoriosAbastecimientoPendientes(
      ahora("2026-05-01", "09:50")
    );

    expect(pendientes).toHaveLength(1);
    expect(pendientes[0]).toMatchObject({
      id: 1,
      minutos_restantes: 10,
      vencido: false,
    });
  });

  it("includes the block exactly at the start of the window", async () => {
    const { service, repo } = build();
    repo.listarPorFecha.mockResolvedValue([bloqueoRow()]);

    const pendientes = await service.recordatoriosAbastecimientoPendientes(
      ahora("2026-05-01", "09:45")
    );

    expect(pendientes).toHaveLength(1);
    expect(pendientes[0].minutos_restantes).toBe(15);
  });

  it("does NOT return the block before the warning window", async () => {
    const { service, repo } = build();
    repo.listarPorFecha.mockResolvedValue([bloqueoRow()]);

    const pendientes = await service.recordatoriosAbastecimientoPendientes(
      ahora("2026-05-01", "09:44")
    );

    expect(pendientes).toEqual([]);
  });

  it("keeps returning an overdue block and flags it", async () => {
    const { service, repo } = build();
    repo.listarPorFecha.mockResolvedValue([bloqueoRow()]);

    const pendientes = await service.recordatoriosAbastecimientoPendientes(
      ahora("2026-05-01", "10:30")
    );

    expect(pendientes).toHaveLength(1);
    expect(pendientes[0]).toMatchObject({ minutos_restantes: -30, vencido: true });
  });

  it("honours a custom warning window", async () => {
    const { service, repo } = build();
    repo.listarPorFecha.mockResolvedValue([bloqueoRow({ recordatorio_minutos: 60 })]);

    const pendientes = await service.recordatoriosAbastecimientoPendientes(
      ahora("2026-05-01", "09:10")
    );

    expect(pendientes).toHaveLength(1);
    expect(pendientes[0].minutos_restantes).toBe(50);
  });

  it("ignores blocks already acknowledged", async () => {
    const { service, repo } = build();
    repo.listarPorFecha.mockResolvedValue([
      bloqueoRow({ recordatorio_atendido_at: "2026-05-01T09:55:00Z" }),
    ]);

    const pendientes = await service.recordatoriosAbastecimientoPendientes(
      ahora("2026-05-01", "09:50")
    );

    expect(pendientes).toEqual([]);
  });

  it("ignores GENERAL blocks", async () => {
    const { service, repo } = build();
    repo.listarPorFecha.mockResolvedValue([bloqueoRow({ tipo: "GENERAL" })]);

    const pendientes = await service.recordatoriosAbastecimientoPendientes(
      ahora("2026-05-01", "09:50")
    );

    expect(pendientes).toEqual([]);
  });

  it("sorts pending reminders by urgency", async () => {
    const { service, repo } = build();
    repo.listarPorFecha.mockResolvedValue([
      bloqueoRow({ id: 1, hora_fin: "10:05:00" }),
      bloqueoRow({ id: 2, hora_fin: "10:00:00" }),
    ]);

    const pendientes = await service.recordatoriosAbastecimientoPendientes(
      ahora("2026-05-01", "09:50")
    );

    expect(pendientes.map((r) => r.id)).toEqual([2, 1]);
  });

  it("reads HH:MM:SS from the database without losing minutes", async () => {
    const { service, repo } = build();
    repo.listarPorFecha.mockResolvedValue([bloqueoRow({ hora_fin: "10:05:00" })]);

    const pendientes = await service.recordatoriosAbastecimientoPendientes(
      ahora("2026-05-01", "09:55")
    );

    expect(pendientes[0].minutos_restantes).toBe(10);
  });
});

// ---------------------------------------------------------------------------
// conflictosDeBloqueo
// ---------------------------------------------------------------------------

describe("HorarioBloqueadoService.conflictosDeBloqueo", () => {
  const rango = { fecha: "2026-05-01", hora_inicio: "10:00", hora_fin: "11:00" };

  it("asks the repository for the active appointments of that exact range", async () => {
    const { service, citas } = build();

    await service.conflictosDeBloqueo(rango);

    expect(citas.listarActivasEnRangoConVehiculo).toHaveBeenCalledWith(
      "2026-05-01",
      "10:00",
      "11:00"
    );
  });

  it("returns the appointment with its vehicle and owner", async () => {
    const { service, citas } = build();
    citas.listarActivasEnRangoConVehiculo.mockResolvedValue([
      { cita: citaRow(), vehiculo: vehiculoRow(), cliente: clienteRow() },
    ]);

    const conflictos = await service.conflictosDeBloqueo(rango);

    expect(conflictos).toEqual([
      {
        id: 30,
        hora: "10:00",
        hora_fin: "11:00",
        duracion_minutos: 60,
        estado: "PROGRAMADA",
        descripcion: null,
        vehiculo: { id: 2, placa: "ABC123", marca: "Toyota", modelo: "Corolla" },
        cliente: { id: 7, nombre: "Ana Perez" },
      },
    ]);
  });

  it("keeps the start time even when it is fractional to the hour", async () => {
    const { service, citas } = build();
    citas.listarActivasEnRangoConVehiculo.mockResolvedValue([
      {
        cita: citaRow({ hora: "10:30:00", duracion_minutos: 90 }),
        vehiculo: vehiculoRow(),
        cliente: clienteRow(),
      },
    ]);

    const [conflicto] = await service.conflictosDeBloqueo(rango);

    expect(conflicto.hora).toBe("10:30");
    expect(conflicto.hora_fin).toBe("12:00");
  });

  it("still reports an orphaned appointment, with null vehicle and owner", async () => {
    const { service, citas } = build();
    citas.listarActivasEnRangoConVehiculo.mockResolvedValue([
      { cita: citaRow(), vehiculo: null, cliente: null },
    ]);

    const [conflicto] = await service.conflictosDeBloqueo(rango);

    expect(conflicto.id).toBe(30);
    expect(conflicto.vehiculo).toBeNull();
    expect(conflicto.cliente).toBeNull();
  });

  it("skips a row whose clock time is null", async () => {
    const { service, citas } = build();
    citas.listarActivasEnRangoConVehiculo.mockResolvedValue([
      { cita: citaRow({ hora: null }), vehiculo: vehiculoRow(), cliente: clienteRow() },
    ]);

    await expect(service.conflictosDeBloqueo(rango)).resolves.toEqual([]);
  });

  it("returns an empty list when the range is free", async () => {
    const { service } = build();

    await expect(service.conflictosDeBloqueo(rango)).resolves.toEqual([]);
  });

  it("rejects an inverted range before touching the repository", async () => {
    const { service, citas } = build();

    await expect(
      service.conflictosDeBloqueo({ ...rango, hora_inicio: "11:00", hora_fin: "10:00" })
    ).rejects.toThrow(/posterior/i);
    expect(citas.listarActivasEnRangoConVehiculo).not.toHaveBeenCalled();
  });

  it.each([
    ["missing date", { hora_inicio: "10:00", hora_fin: "11:00" }],
    ["missing start", { fecha: "2026-05-01", hora_fin: "11:00" }],
    ["malformed start", { fecha: "2026-05-01", hora_inicio: "25:00", hora_fin: "11:00" }],
    ["unknown field", { ...rango, motivo: "x" }],
  ])("rejects a %s", async (_label, input) => {
    const { service, citas } = build();

    await expect(service.conflictosDeBloqueo(input)).rejects.toThrow();
    expect(citas.listarActivasEnRangoConVehiculo).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// atenderRecordatorioAbastecimiento
// ---------------------------------------------------------------------------

describe("HorarioBloqueadoService.atenderRecordatorioAbastecimiento", () => {
  it("stamps the acknowledgement and returns the stored row", async () => {
    const { service, repo } = build();
    const sellado = bloqueoRow({ recordatorio_atendido_at: "2026-05-01T10:00:00Z" });
    repo.marcarRecordatorioAtendido.mockResolvedValue(sellado);

    const resultado = await service.atenderRecordatorioAbastecimiento(1);

    expect(repo.marcarRecordatorioAtendido).toHaveBeenCalledOnce();
    expect(repo.marcarRecordatorioAtendido.mock.calls[0][0]).toBe(1);
    expect(typeof repo.marcarRecordatorioAtendido.mock.calls[0][1]).toBe("string");
    expect(resultado).toEqual(sellado);
  });

  it("rejects a GENERAL block because it has no reminder", async () => {
    const { service, repo } = build();
    repo.obtenerPorId.mockResolvedValue(bloqueoRow({ tipo: "GENERAL" }));

    await expect(service.atenderRecordatorioAbastecimiento(1)).rejects.toThrow(
      /no es de abastecimiento/i
    );
    expect(repo.marcarRecordatorioAtendido).not.toHaveBeenCalled();
  });

  it("rejects an unknown block with 404 semantics", async () => {
    const { service, repo } = build();
    repo.obtenerPorId.mockResolvedValue(null);

    await expect(service.atenderRecordatorioAbastecimiento(99)).rejects.toThrow(
      /no encontrado/i
    );
    expect(repo.marcarRecordatorioAtendido).not.toHaveBeenCalled();
  });

  it("does not invent a 404 when the update matched nothing", async () => {
    const { service, repo } = build();
    repo.marcarRecordatorioAtendido.mockResolvedValue(null);

    await expect(service.atenderRecordatorioAbastecimiento(1)).rejects.toThrow(
      /no encontrado/i
    );
  });
});

// ---------------------------------------------------------------------------
// crear / actualizar keep the new columns
// ---------------------------------------------------------------------------

describe("HorarioBloqueadoService (tipo y recordatorio)", () => {
  const base = { fecha: "2099-05-01", hora_inicio: "09:00", hora_fin: "10:00" };

  it("persists the abastecimiento type and its warning window", async () => {
    const { service, repo } = build();
    repo.crear.mockResolvedValue(bloqueoRow());

    await service.crear({ ...base, tipo: "ABASTECIMIENTO", recordatorio_minutos: 30 });

    expect(repo.crear).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: "ABASTECIMIENTO", recordatorio_minutos: 30 })
    );
  });

  it("defaults to a GENERAL block 15 minutes before", async () => {
    const { service, repo } = build();
    repo.crear.mockResolvedValue(bloqueoRow({ tipo: "GENERAL" }));

    await service.crear(base);

    expect(repo.crear).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: "GENERAL", recordatorio_minutos: 15 })
    );
  });

  it("clears a previous acknowledgement when the kind of block changes", async () => {
    const { service, repo } = build();
    repo.obtenerPorId.mockResolvedValue(
      bloqueoRow({ tipo: "GENERAL", recordatorio_atendido_at: "2026-05-01T09:00:00Z" })
    );
    repo.actualizar.mockResolvedValue(bloqueoRow());

    await service.actualizar(1, { tipo: "ABASTECIMIENTO" });

    expect(repo.actualizar).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ tipo: "ABASTECIMIENTO", recordatorio_atendido_at: null })
    );
  });

  it("does not touch the acknowledgement when only the reason changes", async () => {
    const { service, repo } = build();
    repo.obtenerPorId.mockResolvedValue(
      bloqueoRow({ recordatorio_atendido_at: "2026-05-01T09:00:00Z" })
    );
    repo.actualizar.mockResolvedValue(bloqueoRow());

    await service.actualizar(1, { motivo: "Feriado" });

    expect(repo.actualizar).toHaveBeenCalledWith(1, { motivo: "Feriado" });
  });
});
