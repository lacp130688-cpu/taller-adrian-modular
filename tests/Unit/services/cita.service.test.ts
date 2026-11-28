import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import { ApiError } from "@/lib/errors/api-error";
import { CitaService, type BloqueosPuerto, type CitaPuerto, type ServiciosPuerto, type VehiculosPuerto } from "@/cita/application/use-cases/cita.service";
import type { CitaRepository } from "@/cita/infrastructure/persistence/cita.repository";
import type { HorarioBloqueadoRepository } from "@/horario-bloqueado/infrastructure/persistence/horario-bloqueado.repository";
import type { ServicioRepository } from "@/servicio/infrastructure/persistence/servicio.repository";
import type { VehiculoRepository } from "@/vehiculo/infrastructure/persistence/vehiculo.repository";
import type { CitaMecanicaRow } from "@/lib/supabase/types";
import { FRANJA_MINUTOS } from "@/lib/config/horario";

// ---------------------------------------------------------------------------
// Fakes: the service receives its repositories by constructor, so we inject
// plain objects instead of mocking modules.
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
    eliminar: vi.fn().mockResolvedValue(true),
    obtenerConVehiculo: vi.fn(),
    contar: vi.fn().mockResolvedValue(0),
    // The one-hour sweep runs before almost every read and write; the default
    // is "nothing was overdue" so tests that do not care stay focused.
    cancelarVencidas: vi.fn().mockResolvedValue([]),
    ...over,
  };
}

function makeVehiculos(over: Partial<Record<keyof VehiculoRepository, Mock>> = {}) {
  return {
    obtenerPorId: vi.fn().mockResolvedValue({ id: 1, id_cliente: 1 }),
    obtenerPorCliente: vi.fn().mockResolvedValue([]),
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
    // No order yet: the appointment has never been attended.
    obtenerPorCita: vi.fn().mockResolvedValue(null),
    crear: vi.fn().mockResolvedValue({ id: 1 }),
    ...over,
  };
}

function buildService(
  citas = makeCitas(),
  vehiculos = makeVehiculos(),
  bloqueos = makeBloqueos(),
  servicios = makeServicios()
) {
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

const nuevo = { id_vehiculo: 1, fecha: "2026-05-01", hora: "10:00" };

/**
 * The fixtures are dated 2026-05-01 because that is a Friday (Sundays are
 * closed) and the expectations below are written in terms of that date. The
 * service, however, rejects any slot whose date is already past
 * (`asegurarFechaReservable`), so a test that runs "today" silently rots the
 * moment the calendar overtakes the fixture.
 *
 * Freezing "now" at 11:00Z (07:00 in Bolivia, before the 08:00 case that asserts
 * "starts before opening" and well before the 09:00 opening) keeps every fixture
 * valid regardless of when the suite runs. Moving the literal dates instead
 * would only postpone the same rot to the next milestone, and an arbitrary
 * future date would also have to stay inside the one-month booking window.
 */
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-05-01T11:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

// ---------------------------------------------------------------------------

describe("CitaService.crear", () => {
  it("persists the default duration, the null description and the default state", async () => {
    const { service, citas, bloqueos } = buildService();
    citas.crear.mockResolvedValue(citaRow());

    await service.crear(nuevo);

    expect(citas.crear).toHaveBeenCalledWith({
      id_vehiculo: 1,
      fecha: "2026-05-01",
      hora: "10:00",
      descripcion: null,
      estado: "PROGRAMADA",
      duracion_minutos: FRANJA_MINUTOS,
      // The service resolves the 24-hour confirmation rule here: the fixture
      // starts one hour after the frozen clock, so it is born confirmed.
      confirmada_en: "2026-05-01T11:00:00.000Z",
    });
    // The slot guard queried [10:00, 11:00) and then the blocks.
    expect(citas.listarActivasEnRango).toHaveBeenCalledWith("2026-05-01", "10:00", "11:00", undefined);
    expect(bloqueos.tieneBloqueoEn).toHaveBeenCalledWith("2026-05-01", "10:00", "11:00");
  });

  it("rejects an unknown vehicle with a 404 naming the vehicle", async () => {
    const { service, vehiculos } = buildService();
    vehiculos.obtenerPorId.mockResolvedValue(null);

    const error = await caught(() => service.crear(nuevo));

    expect(error.statusCode).toBe(404);
    expect(error.message).toBe("Vehículo no encontrado");
  });

  it("rejects a double booking with 409 HORARIO_OCUPADO listing the overlaps", async () => {
    const { service, citas } = buildService();
    citas.listarActivasEnRango.mockResolvedValue([citaRow({ id: 7, hora: "10:30" })]);

    const error = await caught(() => service.crear(nuevo));

    expect(error.statusCode).toBe(409);
    expect(error.code).toBe("HORARIO_OCUPADO");
    expect(error.details[0]).toContain("Cita #7");
  });

  it("rejects a slot inside a mechanic's block with 409 HORARIO_BLOQUEADO", async () => {
    const { service, bloqueos } = buildService();
    bloqueos.tieneBloqueoEn.mockResolvedValue(true);

    const error = await caught(() => service.crear(nuevo));

    expect(error.statusCode).toBe(409);
    expect(error.code).toBe("HORARIO_BLOQUEADO");
  });

  it("skips every slot check when the appointment is created already CANCELADA", async () => {
    const { service, citas, bloqueos } = buildService();
    citas.crear.mockResolvedValue(citaRow({ estado: "CANCELADA" }));

    await service.crear({ ...nuevo, estado: "CANCELADA" });

    expect(citas.listarActivasEnRango).not.toHaveBeenCalled();
    expect(bloqueos.tieneBloqueoEn).not.toHaveBeenCalled();
  });

  it("surfaces a 400 when the slot would cross midnight", async () => {
    const { service } = buildService();

    const error = await caught(() => service.crear({ ...nuevo, hora: "23:30", duracion_minutos: 60 }));

    expect(error.statusCode).toBe(400);
    expect(error.message).toBe("Franja fuera del horario de atención");
  });

  it("throws the ZodError untouched when the payload is invalid", async () => {
    const { service } = buildService();

    await expect(service.crear({ id_vehiculo: 1, fecha: "2026-05-01", hora: "25:00" })).rejects.toThrow();
  });
});

describe("CitaService: ventana de atención", () => {
  it("rejects a slot that starts before opening, before touching the agenda", async () => {
    const { service, citas } = buildService();

    const error = await caught(() => service.crear({ ...nuevo, hora: "08:00" }));

    expect(error.statusCode).toBe(400);
    expect(error.message).toBe("Franja fuera del horario de atención");
    // The window is checked FIRST: a slot the shop does not sell is invalid no
    // matter who else booked it, so the overlap query never runs.
    expect(citas.listarActivasEnRango).not.toHaveBeenCalled();
  });

  it("rejects a slot that starts inside but ends after closing", async () => {
    const { service } = buildService();

    const error = await caught(() => service.crear({ ...nuevo, hora: "17:30", duracion_minutos: 60 }));

    expect(error.statusCode).toBe(400);
    expect(error.message).toBe("Franja fuera del horario de atención");
  });

  it("accepts the last slot of the day (17:00 + 60 ends exactly at closing)", async () => {
    const { service, citas } = buildService();
    citas.crear.mockResolvedValue(citaRow({ hora: "17:00" }));

    await service.crear({ ...nuevo, hora: "17:00" });

    expect(citas.crear).toHaveBeenCalled();
  });

  it("accepts an off-grid slot inside the window (09:30)", async () => {
    const { service, citas } = buildService();
    citas.crear.mockResolvedValue(citaRow({ hora: "09:30" }));

    await service.crear({ ...nuevo, hora: "09:30" });

    expect(citas.crear).toHaveBeenCalled();
  });

  it("skips the window check when the appointment is created already CANCELADA", async () => {
    const { service, citas } = buildService();
    citas.crear.mockResolvedValue(citaRow({ estado: "CANCELADA" }));

    await service.crear({ ...nuevo, hora: "06:00", estado: "CANCELADA" });

    expect(citas.crear).toHaveBeenCalled();
  });
});

describe("CitaService.listar", () => {
  it("forwards the range and the state filter when provided", async () => {
    const { service, citas } = buildService();

    await service.listar({ from: 0, to: 49, limit: 50, offset: 0 }, "ATENDIDA");

    expect(citas.listar).toHaveBeenCalledWith({ rango: { from: 0, to: 49 }, estado: "ATENDIDA" });
  });

  it("omits the state key entirely when no filter is given", async () => {
    const { service, citas } = buildService();

    await service.listar({ from: 0, to: 49, limit: 50, offset: 0 });

    expect(citas.listar).toHaveBeenCalledWith({ rango: { from: 0, to: 49 } });
  });
});

describe("CitaService.obtener / eliminar", () => {
  it("throws 404 when the appointment does not exist", async () => {
    const { service } = buildService();

    expect((await caught(() => service.obtener(99))).statusCode).toBe(404);
  });

  it("throws 404 when the delete reports nothing removed", async () => {
    const { service, citas } = buildService();
    citas.obtenerPorId.mockResolvedValue(citaRow());
    citas.eliminar.mockResolvedValue(false);

    expect((await caught(() => service.eliminar(1))).statusCode).toBe(404);
  });
});

describe("CitaService.actualizar", () => {
  it("rejects a state outside the closed set at the schema boundary, before any row is touched", async () => {
    const { service, citas } = buildService();
    citas.obtenerPorId.mockResolvedValue(citaRow());

    // The update schema carries the estado enum, so an unknown state never
    // reaches `validarEstado` here - it fails Zod first (the service-level 400
    // is exercised through `cambiarEstado`, below).
    await expect(service.actualizar(1, { estado: "BORRADA" })).rejects.toThrow();
    expect(citas.actualizar).not.toHaveBeenCalled();
  });

  it("re-runs the slot guard against the merged values and excludes itself", async () => {
    const { service, citas } = buildService();
    citas.obtenerPorId.mockResolvedValue(citaRow({ fecha: "2026-05-01", hora: "10:00" }));
    citas.actualizar.mockResolvedValue(citaRow({ hora: "11:00" }));

    await service.actualizar(1, { hora: "11:00" });

    expect(citas.listarActivasEnRango).toHaveBeenCalledWith("2026-05-01", "11:00", "12:00", 1);
  });

  it("does not run the slot guard when only the description changes", async () => {
    const { service, citas } = buildService();
    citas.obtenerPorId.mockResolvedValue(citaRow());
    citas.actualizar.mockResolvedValue(citaRow({ descripcion: "Ruido" }));

    await service.actualizar(1, { descripcion: "Ruido" });

    expect(citas.listarActivasEnRango).not.toHaveBeenCalled();
  });

  it("throws 404 when the update targets a row that vanished", async () => {
    const { service, citas } = buildService();
    citas.obtenerPorId.mockResolvedValue(citaRow());
    citas.actualizar.mockResolvedValue(null);

    expect((await caught(() => service.actualizar(1, { descripcion: "x" }))).statusCode).toBe(404);
  });
});

describe("CitaService.cambiarEstado", () => {
  it("validates the state and returns the transitioned row", async () => {
    const { service, citas } = buildService();
    citas.obtenerPorId.mockResolvedValue(citaRow());
    citas.cambiarEstado.mockResolvedValue(citaRow({ estado: "ATENDIDA" }));

    const result = await service.cambiarEstado(1, "ATENDIDA");

    expect(result.estado).toBe("ATENDIDA");
    expect(citas.cambiarEstado).toHaveBeenCalledWith(1, "ATENDIDA");
  });

  it("rejects a state outside the closed set", async () => {
    const { service } = buildService();

    expect((await caught(() => service.cambiarEstado(1, "PENDIENTE"))).statusCode).toBe(400);
  });
});

describe("CitaService: atendida genera su orden de servicio", () => {
  it("creates the order on the transition to ATENDIDA, copying the appointment", async () => {
    const { service, citas, servicios } = buildService();
    citas.obtenerPorId.mockResolvedValue(citaRow());
    citas.cambiarEstado.mockResolvedValue(
      citaRow({ estado: "ATENDIDA", duracion_minutos: 90, descripcion: "Cambio de aceite" })
    );

    await service.cambiarEstado(1, "ATENDIDA");

    expect(servicios.obtenerPorCita).toHaveBeenCalledWith(1);
    expect(servicios.crear).toHaveBeenCalledWith({
      id_vehiculo: 1,
      id_cita: 1,
      descripcion: "Cambio de aceite",
      mano_obra: 0,
      tiempo_trabajo: 0,
      fecha: "2026-05-01",
    });
  });

  it("does not preload the planned slot as time worked (the mechanic records it)", async () => {
    const { service, citas, servicios } = buildService();
    citas.obtenerPorId.mockResolvedValue(citaRow());
    // A 4-hour slot: `duracion_minutos` is the agenda reservation implied by the
    // job type the client picked, NOT hours already put into the vehicle.
    citas.cambiarEstado.mockResolvedValue(citaRow({ estado: "ATENDIDA", duracion_minutos: 240 }));

    await service.cambiarEstado(1, "ATENDIDA");

    expect(servicios.crear).toHaveBeenCalledWith(expect.objectContaining({ tiempo_trabajo: 0 }));
  });

  it("does not create a second order when the appointment already has one", async () => {
    const { service, citas, servicios } = buildService();
    citas.obtenerPorId.mockResolvedValue(citaRow());
    citas.cambiarEstado.mockResolvedValue(citaRow({ estado: "ATENDIDA" }));
    servicios.obtenerPorCita.mockResolvedValue({ id: 5, id_cita: 1 });

    await service.cambiarEstado(1, "ATENDIDA");

    expect(servicios.crear).not.toHaveBeenCalled();
  });

  it("does not touch the orders when the appointment is cancelled", async () => {
    const { service, citas, servicios } = buildService();
    citas.obtenerPorId.mockResolvedValue(citaRow());
    citas.cambiarEstado.mockResolvedValue(citaRow({ estado: "CANCELADA" }));

    await service.cambiarEstado(1, "CANCELADA");

    expect(servicios.obtenerPorCita).not.toHaveBeenCalled();
    expect(servicios.crear).not.toHaveBeenCalled();
  });

  it("creates the order through the generic update when it sets ATENDIDA", async () => {
    const { service, citas, servicios } = buildService();
    citas.obtenerPorId.mockResolvedValue(citaRow());
    citas.actualizar.mockResolvedValue(citaRow({ estado: "ATENDIDA" }));

    await service.actualizar(1, { estado: "ATENDIDA" });

    expect(servicios.crear).toHaveBeenCalledTimes(1);
  });

  it("leaves the orders alone when the update does not reach ATENDIDA", async () => {
    const { service, citas, servicios } = buildService();
    citas.obtenerPorId.mockResolvedValue(citaRow());
    citas.actualizar.mockResolvedValue(citaRow({ descripcion: "Ruido" }));

    await service.actualizar(1, { descripcion: "Ruido" });

    expect(servicios.crear).not.toHaveBeenCalled();
  });
});

describe("CitaService.obtenerConVehiculo / contar", () => {
  it("throws 404 when the detail row is missing", async () => {
    const { service, citas } = buildService();
    citas.obtenerConVehiculo.mockResolvedValue(null);

    expect((await caught(() => service.obtenerConVehiculo(1))).statusCode).toBe(404);
  });

  it("delegates the count to the repository", async () => {
    const { service, citas } = buildService();
    citas.contar.mockResolvedValue(4);

    expect(await service.contar("PROGRAMADA")).toBe(4);
    expect(citas.contar).toHaveBeenCalledWith("PROGRAMADA");
  });
});

describe("CitaService self-service ownership", () => {
  it("crearParaCliente rejects a vehicle owned by someone else with the same 404", async () => {
    const { service, vehiculos } = buildService();
    vehiculos.obtenerPorId.mockResolvedValue({ id: 1, id_cliente: 999 });

    const error = await caught(() => service.crearParaCliente(1, nuevo));

    expect(error.statusCode).toBe(404);
    expect(error.message).toBe("Vehículo no encontrado");
  });

  it("obtenerDeCliente hides someone else's appointment behind a 404", async () => {
    const { service, citas, vehiculos } = buildService();
    citas.obtenerPorId.mockResolvedValue(citaRow());
    vehiculos.obtenerPorId.mockResolvedValue({ id: 1, id_cliente: 999 });

    const error = await caught(() => service.obtenerDeCliente(1, 1));

    expect(error.statusCode).toBe(404);
    expect(error.message).toBe("Cita no encontrada");
  });

  it("actualizarDeCliente rejects state/vehicle changes with a 400", async () => {
    const { service } = buildService();

    const error = await caught(() => service.actualizarDeCliente(1, 1, { estado: "CANCELADA" }));

    expect(error.statusCode).toBe(400);
    expect(error.message).toBe("No puedes modificar ese campo desde tu cuenta");
  });

  it("listarDeCliente resolves the customer's vehicles first", async () => {
    const { service, vehiculos, citas } = buildService();
    vehiculos.obtenerPorCliente.mockResolvedValue([{ id: 3 }, { id: 8 }]);

    await service.listarDeCliente(1, { from: 0, to: 49, limit: 50, offset: 0 });

    expect(citas.listar).toHaveBeenCalledWith({ rango: { from: 0, to: 49 }, idsVehiculo: [3, 8] });
  });

  it("eliminarDeCliente removes the row once ownership is proven", async () => {
    const { service, citas, vehiculos } = buildService();
    citas.obtenerPorId.mockResolvedValue(citaRow());
    vehiculos.obtenerPorId.mockResolvedValue({ id: 1, id_cliente: 1 });

    await service.eliminarDeCliente(1, 1);

    expect(citas.eliminar).toHaveBeenCalledWith(1);
  });
});

describe("CitaService.disponibilidad", () => {
  it("returns one free slot per hour from opening to closing", async () => {
    const { service } = buildService();

    const result = await service.disponibilidad("2026-05-01");

    expect(result.fecha).toBe("2026-05-01");
    expect(result.franjas).toHaveLength(9); // 09:00 .. 17:00 (última franja empieza 17:00)
    expect(result.franjas[0]).toEqual({ hora: "09:00", disponible: true });
    expect(result.franjas.at(-1)).toEqual({ hora: "17:00", disponible: true });
  });

  it("marks a slot as reserved when an active appointment overlaps it", async () => {
    const { service, citas } = buildService();
    citas.listarActivasEnRango.mockResolvedValue([citaRow({ hora: "10:30", duracion_minutos: 60 })]);

    const result = await service.disponibilidad("2026-05-01");
    const diez = result.franjas.find((franja) => franja.hora === "10:00");
    const nueve = result.franjas.find((franja) => franja.hora === "09:00");

    expect(diez).toEqual({ hora: "10:00", disponible: false, motivo: "reservada" });
    expect(nueve?.disponible).toBe(true);
  });

  it("marks a slot as blocked when no appointment overlaps but a block does", async () => {
    const { service, bloqueos } = buildService();
    bloqueos.listarPorFecha.mockResolvedValue([{ hora_inicio: "14:00", hora_fin: "15:00" }]);

    const result = await service.disponibilidad("2026-05-01");
    const catorce = result.franjas.find((franja) => franja.hora === "14:00");

    expect(catorce).toEqual({ hora: "14:00", disponible: false, motivo: "bloqueada" });
  });

  it("prefers 'reservada' over 'bloqueada' when both overlap", async () => {
    const { service, citas, bloqueos } = buildService();
    citas.listarActivasEnRango.mockResolvedValue([citaRow({ hora: "09:00", duracion_minutos: 60 })]);
    bloqueos.listarPorFecha.mockResolvedValue([{ hora_inicio: "09:00", hora_fin: "10:00" }]);

    const result = await service.disponibilidad("2026-05-01");

    expect(result.franjas[0].motivo).toBe("reservada");
  });

  it("rejects a missing or impossible date with a 400", async () => {
    const { service } = buildService();

    expect((await caught(() => service.disponibilidad(null))).statusCode).toBe(400);
    expect((await caught(() => service.disponibilidad("2026-02-30"))).statusCode).toBe(400);
    expect((await caught(() => service.disponibilidad("01-05-2026"))).statusCode).toBe(400);
  });
});

describe("CitaService.cancelarVencidas", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  // The cutoff is derived from "now" minus the one-hour grace period, in Bolivia
  // local time (UTC-4). Freezing the clock is the only way to assert the exact
  // strings handed to the repository, and the strings are the whole rule.
  function congelarAhora(isoUtc: string): void {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(isoUtc));
  }

  it("sweeps with a cutoff of now minus one hour in Bolivia time", async () => {
    // 17:30 UTC = 13:30 in Bolivia; one hour earlier is 12:30 the same day.
    congelarAhora("2026-05-01T17:30:00Z");
    const { service, citas } = buildService();

    await service.cancelarVencidas();

    expect(citas.cancelarVencidas).toHaveBeenCalledWith("2026-05-01", "12:30");
  });

  it("rolls the cutoff back to the previous day across midnight", async () => {
    // 04:30 UTC = 00:30 in Bolivia; one hour earlier is 23:30 of the day before.
    // Computing this without shifting the DATE too would cancel a whole extra day.
    congelarAhora("2026-05-02T04:30:00Z");
    const { service, citas } = buildService();

    await service.cancelarVencidas();

    expect(citas.cancelarVencidas).toHaveBeenCalledWith("2026-05-01", "23:30");
  });

  it("sweeps before listing and reports how many appointments it cancelled", async () => {
    const { service, citas } = buildService();
    citas.cancelarVencidas.mockResolvedValue([citaRow({ id: 1 }), citaRow({ id: 2 })]);
    citas.listar.mockResolvedValue({ data: [citaRow({ id: 3 })], total: 1 });

    const resultado = await service.listar({ from: 0, to: 49, limit: 50, offset: 0 });

    expect(resultado.canceladasAutomaticamente).toBe(2);
    expect(resultado.data).toEqual([citaRow({ id: 3 })]);
    // The sweep has to happen first: the list must reflect the post-sweep state.
    expect(citas.cancelarVencidas.mock.invocationCallOrder[0]).toBeLessThan(
      citas.listar.mock.invocationCallOrder[0]
    );
  });

  it("reports zero when nothing was overdue", async () => {
    const { service } = buildService();

    const resultado = await service.listar({ from: 0, to: 49, limit: 50, offset: 0 });

    expect(resultado.canceladasAutomaticamente).toBe(0);
  });

  it("sweeps before reading a single appointment", async () => {
    const { service, citas } = buildService();
    citas.obtenerPorId.mockResolvedValue(citaRow());

    await service.obtener(1);

    expect(citas.cancelarVencidas).toHaveBeenCalledTimes(1);
    expect(citas.cancelarVencidas.mock.invocationCallOrder[0]).toBeLessThan(
      citas.obtenerPorId.mock.invocationCallOrder[0]
    );
  });
});
