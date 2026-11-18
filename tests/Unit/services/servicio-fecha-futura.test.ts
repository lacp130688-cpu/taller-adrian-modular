import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/errors/api-error";
import type {
  CitaRepository,
  InventarioRepository,
  RepuestoRepository,
  ServicioRepository,
  VehiculoRepository,
} from "@/lib/repositories";
import { ahoraEnTaller } from "@/lib/services/horario-bloqueado.service";
import { ServicioService } from "@/lib/services/servicio.service";
import type { RepuestoInsumoRow, ServicioMecanicoRow } from "@/lib/supabase/types";

// ---------------------------------------------------------------------------
// Fakes (same shape as tests/services/servicio.service.test.ts)
// ---------------------------------------------------------------------------

function servicioRow(over: Partial<ServicioMecanicoRow> = {}): ServicioMecanicoRow {
  return {
    id: 1,
    id_vehiculo: 1,
    descripcion: null,
    mano_obra: 100,
    tiempo_trabajo: 60,
    fecha: null,
    concluido_at: null,
    concluido_por: null,
    ...over,
  } as unknown as ServicioMecanicoRow;
}

function repuestoRow(over: Partial<RepuestoInsumoRow> = {}): RepuestoInsumoRow {
  return { id: 10, nombre: "Filtro", precio_venta: 50, cantidad_maxima: null, ...over } as unknown as RepuestoInsumoRow;
}

function makeServicios(over: Record<string, unknown> = {}) {
  return {
    listar: vi.fn().mockResolvedValue({ data: [], total: 0 }),
    obtenerPorId: vi.fn().mockResolvedValue(servicioRow()),
    crear: vi.fn(),
    actualizar: vi.fn(),
    eliminar: vi.fn().mockResolvedValue(true),
    obtenerConDetalles: vi.fn(),
    listarConsumos: vi.fn().mockResolvedValue([]),
    crearConsumo: vi.fn(),
    actualizarConsumo: vi.fn(),
    eliminarConsumo: vi.fn().mockResolvedValue(true),
    obtenerConsumoPorId: vi.fn(),
    ...over,
  };
}

function makeVehiculos(over: Record<string, unknown> = {}) {
  return { obtenerPorId: vi.fn().mockResolvedValue({ id: 1, id_cliente: 1 }), ...over };
}

function makeRepuestos(over: Record<string, unknown> = {}) {
  return { obtenerPorId: vi.fn().mockResolvedValue(repuestoRow()), ...over };
}

function makeInventario(over: Record<string, unknown> = {}) {
  return {
    stockDeRepuesto: vi.fn().mockResolvedValue(100),
    crearMovimiento: vi.fn().mockResolvedValue(undefined),
    ...over,
  };
}

function makeCitas(over: Record<string, unknown> = {}) {
  return { obtenerPorId: vi.fn().mockResolvedValue({ id: 5, id_vehiculo: 1 }), ...over };
}

function build(
  servicios = makeServicios(),
  vehiculos = makeVehiculos(),
  repuestos = makeRepuestos(),
  inventario = makeInventario(),
  citas = makeCitas()
) {
  const service = new ServicioService(
    servicios as unknown as ServicioRepository,
    vehiculos as unknown as VehiculoRepository,
    repuestos as unknown as RepuestoRepository,
    inventario as unknown as InventarioRepository,
    citas as unknown as CitaRepository
  );
  return { service, servicios, vehiculos, repuestos, inventario, citas };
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

// ---------------------------------------------------------------------------

/** `YYYY-MM-DD` shifted `dias` days from the workshop-local date. */
function desplazar(iso: string, dias: number): string {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

const admin = { userId: "u-1", email: "admin@taller.com", role: "ADMIN" };

describe("ServicioService.concluir: fecha futura", () => {
  it("rejects closing an order dated tomorrow (409) without writing anything", async () => {
    const { service, servicios } = build();
    const hoy = ahoraEnTaller().fecha;
    servicios.obtenerPorId.mockResolvedValue(
      servicioRow({ fecha: desplazar(hoy, 1), concluido_at: null })
    );

    const error = await caught(() => service.concluir(1, admin as never));

    expect(error.statusCode).toBe(409);
    expect(error.message).toBe("La orden de servicio tiene una fecha futura");
    expect(servicios.actualizar).not.toHaveBeenCalled();
  });

  it("accepts the workshop's today", async () => {
    const { service, servicios } = build();
    const hoy = ahoraEnTaller().fecha;
    servicios.obtenerPorId.mockResolvedValue(servicioRow({ fecha: hoy, concluido_at: null }));
    servicios.actualizar.mockResolvedValue(servicioRow({ fecha: hoy, concluido_at: "2026-01-01T10:00:00Z" }));

    await service.concluir(1, admin as never);

    expect(servicios.actualizar).toHaveBeenCalledWith(1, {
      concluido_at: expect.any(String),
      concluido_por: "admin@taller.com",
    });
  });

  it("accepts a past date", async () => {
    const { service, servicios } = build();
    const ayer = desplazar(ahoraEnTaller().fecha, -1);
    servicios.obtenerPorId.mockResolvedValue(servicioRow({ fecha: ayer, concluido_at: null }));
    servicios.actualizar.mockResolvedValue(servicioRow({ fecha: ayer, concluido_at: "2026-01-01T10:00:00Z" }));

    await service.concluir(1, admin as never);

    expect(servicios.actualizar).toHaveBeenCalled();
  });

  it("accepts a null date (nothing to compare)", async () => {
    const { service, servicios } = build();
    servicios.obtenerPorId.mockResolvedValue(servicioRow({ fecha: null, concluido_at: null }));
    servicios.actualizar.mockResolvedValue(servicioRow({ concluido_at: "2026-01-01T10:00:00Z" }));

    await service.concluir(1, admin as never);

    expect(servicios.actualizar).toHaveBeenCalled();
  });

  it("keeps the already-concluded 409 ahead of the future-date check", async () => {
    const { service, servicios } = build();
    const hoy = ahoraEnTaller().fecha;
    servicios.obtenerPorId.mockResolvedValue(
      servicioRow({ fecha: desplazar(hoy, 1), concluido_at: "2026-01-01T10:00:00Z" })
    );

    const error = await caught(() => service.concluir(1, admin as never));

    expect(error.statusCode).toBe(409);
    expect(error.message).toBe("La orden de servicio ya está concluida");
    expect(servicios.actualizar).not.toHaveBeenCalled();
  });
});
