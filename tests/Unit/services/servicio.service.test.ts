import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/errors/api-error";
import type { CitaFila } from "@/cita/domain/entities/cita";
import type { ConsumoConRepuestoFila as ConsumoRow, OrdenServicioFila as ServicioMecanicoRow } from "@/servicio/domain/entities/servicio";
import type { RepuestoFila as RepuestoInsumoRow } from "@/inventario/domain/entities/repuesto-inventario";
import { ServicioService } from "@/servicio/application/use-cases/servicio.service";
import { citaRow, vehiculoRow } from "./servicio.fakes";

// ---------------------------------------------------------------------------
// Fakes
// ---------------------------------------------------------------------------

const CREADO = "2026-05-01T00:00:00Z";

function servicioRow(over: Partial<ServicioMecanicoRow> = {}): ServicioMecanicoRow {
  return {
    id: 1,
    id_vehiculo: 1,
    id_cita: null,
    descripcion: null,
    mano_obra: 100,
    tiempo_trabajo: 60,
    fecha: null,
    created_at: CREADO,
    concluido_at: null,
    concluido_por: null,
    ...over,
  } satisfies ServicioMecanicoRow;
}

function consumoRow(over: Partial<ConsumoRow> = {}): ConsumoRow {
  return {
    id: 1,
    id_servicio: 1,
    id_repuesto: 10,
    cantidad: 2,
    precio_unitario: 50,
    created_at: CREADO,
    repuesto_nombre: "Filtro",
    repuesto_marca: null,
    repuesto_tamano: null,
    repuesto_modelo_aplica: null,
    repuesto_nro_parte: null,
    repuesto_unidad_medida: null,
    ...over,
  } satisfies ConsumoRow;
}

function repuestoRow(over: Partial<RepuestoInsumoRow> = {}): RepuestoInsumoRow {
  return {
    id: 10, nombre: "Filtro", tipo: "FILTROS", marca: null, nro_parte: null, tamano: null,
    modelo_aplica: null, unidad_medida: null, stock_minimo: null, precio_compra: 20,
    precio_venta: 50, cantidad_maxima: null, created_at: CREADO, ...over,
  } satisfies RepuestoInsumoRow;
}

function makeServicios(over: Record<string, unknown> = {}) {
  return {
    listar: vi.fn().mockResolvedValue({ data: [], total: 0 }),
    obtenerPorId: vi.fn().mockResolvedValue(servicioRow()),
    crear: vi.fn(),
    actualizar: vi.fn(),
    eliminar: vi.fn().mockResolvedValue(true),
    obtenerConDetalles: vi.fn(),
    listarTiemposPorCitas: vi.fn().mockResolvedValue(new Map<number, number>()),
    listarConsumos: vi.fn().mockResolvedValue([]),
    crearConsumo: vi.fn(),
    actualizarConsumo: vi.fn(),
    eliminarConsumo: vi.fn().mockResolvedValue(true),
    obtenerConsumoPorId: vi.fn(),
    ...over,
  };
}

function makeVehiculos() {
  return { obtenerPorId: vi.fn().mockResolvedValue(vehiculoRow()) };
}

function makeRepuestos() {
  return { obtenerPorId: vi.fn().mockResolvedValue(repuestoRow()) };
}

function makeInventario() {
  return {
    stockDeRepuesto: vi.fn().mockResolvedValue(100),
    crearMovimiento: vi.fn().mockResolvedValue(undefined),
  };
}

function makeCitas() {
  const cita: CitaFila | null = citaRow();
  return { obtenerPorId: vi.fn().mockResolvedValue(cita) };
}

function build(
  servicios = makeServicios(),
  vehiculos = makeVehiculos(),
  repuestos = makeRepuestos(),
  inventario = makeInventario(),
  citas = makeCitas()
) {
  const service = new ServicioService(servicios, vehiculos, repuestos, inventario, citas);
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

describe("ServicioService.crear / actualizar", () => {
  it("creates with a null description and null date by default", async () => {
    const { service, servicios } = build();
    servicios.crear.mockResolvedValue(servicioRow());

    await service.crear({ id_vehiculo: 1, mano_obra: 250 });

    expect(servicios.crear).toHaveBeenCalledWith({
      id_vehiculo: 1,
      id_cita: null,
      descripcion: null,
      mano_obra: 250,
      tiempo_trabajo: 0,
      fecha: null,
    });
  });

  it("rejects an unknown vehicle with a 404", async () => {
    const { service, vehiculos } = build();
    vehiculos.obtenerPorId.mockResolvedValue(null);

    const error = await caught(() => service.crear({ id_vehiculo: 5 }));

    expect(error.statusCode).toBe(404);
    expect(error.message).toBe("Vehículo no encontrado");
  });

  it("only forwards the keys present in a partial update", async () => {
    const { service, servicios } = build();
    servicios.actualizar.mockResolvedValue(servicioRow({ mano_obra: 300 }));

    await service.actualizar(1, { mano_obra: 300 });

    expect(servicios.actualizar).toHaveBeenCalledWith(1, { mano_obra: 300 });
  });

  it("throws 404 when updating a service that vanished", async () => {
    const { service, servicios } = build();
    servicios.obtenerPorId.mockResolvedValue(null);

    expect((await caught(() => service.actualizar(1, { mano_obra: 1 }))).statusCode).toBe(404);
  });
});

describe("ServicioService.crear / actualizar (id_cita)", () => {
  it("persists the informed appointment link on create", async () => {
    const { service, servicios, citas } = build();
    servicios.crear.mockResolvedValue(servicioRow({ id_cita: 5 }));

    await service.crear({ id_vehiculo: 1, id_cita: 5 });

    expect(citas.obtenerPorId).toHaveBeenCalledWith(5);
    expect(servicios.crear).toHaveBeenCalledWith(
      expect.objectContaining({ id_vehiculo: 1, id_cita: 5 })
    );
  });

  it("persists a null link when the create payload carries no id_cita", async () => {
    const { service, servicios, citas } = build();
    servicios.crear.mockResolvedValue(servicioRow({ id_cita: null }));

    await service.crear({ id_vehiculo: 1 });

    expect(citas.obtenerPorId).not.toHaveBeenCalled();
    expect(servicios.crear).toHaveBeenCalledWith(
      expect.objectContaining({ id_cita: null })
    );
  });

  it("throws 404 for an unknown appointment", async () => {
    const { service, citas } = build();
    citas.obtenerPorId.mockResolvedValue(null);

    const error = await caught(() => service.crear({ id_vehiculo: 1, id_cita: 99 }));

    expect(error.statusCode).toBe(404);
    expect(error.message).toBe("Visita no encontrada");
  });

  it("throws 400 when the appointment belongs to another vehicle", async () => {
    const { service, citas } = build();
    citas.obtenerPorId.mockResolvedValue(citaRow({ id_vehiculo: 2 }));

    const error = await caught(() => service.crear({ id_vehiculo: 1, id_cita: 5 }));

    expect(error.statusCode).toBe(400);
    expect(error.message).toBe("La visita no corresponde a ese vehículo");
  });

  it("unlinks the order when the update sends id_cita: null", async () => {
    const { service, servicios } = build();
    servicios.actualizar.mockResolvedValue(servicioRow({ id_cita: null }));

    await service.actualizar(1, { id_cita: null });

    expect(servicios.actualizar).toHaveBeenCalledWith(1, { id_cita: null });
  });

  it("leaves the existing link untouched when the update omits id_cita", async () => {
    const { service, servicios, citas } = build();
    servicios.actualizar.mockResolvedValue(servicioRow({ mano_obra: 300 }));

    await service.actualizar(1, { mano_obra: 300 });

    expect(citas.obtenerPorId).not.toHaveBeenCalled();
    expect(servicios.actualizar).toHaveBeenCalledWith(1, { mano_obra: 300 });
  });

  it("validates the appointment against the vehicle already on the order", async () => {
    const { service, servicios, citas } = build();
    servicios.actualizar.mockResolvedValue(servicioRow({ id_cita: 5 }));
    // The order sits on vehicle 1; the visit belongs to vehicle 7.
    citas.obtenerPorId.mockResolvedValue(citaRow({ id_vehiculo: 7 }));

    const error = await caught(() => service.actualizar(1, { id_cita: 5 }));

    expect(error.statusCode).toBe(400);
    expect(servicios.actualizar).not.toHaveBeenCalled();
  });

  it("refuses to move a linked order to another vehicle without a new visit", async () => {
    const { service, servicios, vehiculos } = build();
    // The admin form clears its visit select on a vehicle change, so it sends
    // `id_vehiculo` alone. Keeping the old link would point at another car.
    servicios.obtenerPorId.mockResolvedValue(servicioRow({ id_vehiculo: 1, id_cita: 5 }));
    vehiculos.obtenerPorId.mockResolvedValue(vehiculoRow({ id: 7 }));

    const error = await caught(() => service.actualizar(1, { id_vehiculo: 7 }));

    expect(error.statusCode).toBe(400);
    expect(error.message).toBe("Elegí una visita para esa orden");
    expect(servicios.actualizar).not.toHaveBeenCalled();
  });

  it("moves the order when the payload brings a visit of the new vehicle", async () => {
    const { service, servicios, vehiculos, citas } = build();
    servicios.obtenerPorId.mockResolvedValue(servicioRow({ id_vehiculo: 1, id_cita: 5 }));
    servicios.actualizar.mockResolvedValue(servicioRow({ id_vehiculo: 7, id_cita: 9 }));
    vehiculos.obtenerPorId.mockResolvedValue(vehiculoRow({ id: 7 }));
    citas.obtenerPorId.mockResolvedValue(citaRow({ id: 9, id_vehiculo: 7 }));

    await service.actualizar(1, { id_vehiculo: 7, id_cita: 9 });

    expect(citas.obtenerPorId).toHaveBeenCalledWith(9);
    expect(servicios.actualizar).toHaveBeenCalledWith(1, expect.objectContaining({
      id_vehiculo: 7,
      id_cita: 9,
    }));
  });
});

describe("ServicioService.calcularCosto", () => {
  it("sums the frozen prices and reports the weighted average", async () => {
    const { service, servicios } = build();
    servicios.obtenerPorId.mockResolvedValue(servicioRow({ mano_obra: 100 }));
    servicios.listarConsumos.mockResolvedValue([
      consumoRow({ cantidad: 2, precio_unitario: 50 }),
      consumoRow({ id: 2, cantidad: 3, precio_unitario: 10 }),
    ]);

    const costo = await service.calcularCosto(1);

    expect(costo).toEqual({
      id_servicio: 1,
      mano_obra: 100,
      total_materiales: 130,
      precio_unitario_promedio: 26, // 130 / 5
      total_servicio: 230,
    });
  });

  it("reports a null average when the order has no materials", async () => {
    const { service, servicios } = build();
    servicios.listarConsumos.mockResolvedValue([]);

    const costo = await service.calcularCosto(1);

    expect(costo.total_materiales).toBe(0);
    expect(costo.precio_unitario_promedio).toBeNull();
  });

  it("throws 404 when the order does not exist", async () => {
    const { service, servicios } = build();
    servicios.obtenerPorId.mockResolvedValue(null);

    expect((await caught(() => service.calcularCosto(9))).statusCode).toBe(404);
  });
});

describe("ServicioService.registrarConsumo", () => {
  it("freezes the catalogue price and appends a matching SALIDA", async () => {
    const { service, servicios, repuestos, inventario } = build();
    servicios.crearConsumo.mockResolvedValue(consumoRow({ cantidad: 3, precio_unitario: 77 }));

    await service.registrarConsumo(1, { id_repuesto: 10, cantidad: 3 });

    expect(repuestos.obtenerPorId).toHaveBeenCalledWith(10);
    expect(servicios.crearConsumo).toHaveBeenCalledWith({
      id_servicio: 1,
      id_repuesto: 10,
      cantidad: 3,
      precio_unitario: 50, // the catalogue price, not client supplied
    });
    expect(inventario.crearMovimiento).toHaveBeenCalledWith({
      id_repuesto: 10,
      tipo: "SALIDA",
      cantidad: 3,
    });
  });

  it("throws 404 when the part does not exist", async () => {
    const { service, repuestos } = build();
    repuestos.obtenerPorId.mockResolvedValue(null);

    const error = await caught(() => service.registrarConsumo(1, { id_repuesto: 99, cantidad: 1 }));

    expect(error.statusCode).toBe(404);
    expect(error.message).toBe("Repuesto no encontrado");
  });

  it("refuses a part with a negative sale price (409)", async () => {
    const { service, repuestos } = build();
    repuestos.obtenerPorId.mockResolvedValue(repuestoRow({ precio_venta: -1 }));

    expect((await caught(() => service.registrarConsumo(1, { id_repuesto: 10, cantidad: 1 }))).statusCode).toBe(409);
  });

  it("refuses a consumption larger than the available stock (409)", async () => {
    const { service, inventario } = build();
    inventario.stockDeRepuesto.mockResolvedValue(2);

    const error = await caught(() => service.registrarConsumo(1, { id_repuesto: 10, cantidad: 3 }));

    expect(error.statusCode).toBe(409);
    expect(error.message).toBe("No hay stock suficiente del repuesto");
  });

  it("rolls the consumption back and rethrows when the movement insert fails", async () => {
    const { service, servicios, inventario } = build();
    const boom = new Error("network down");
    servicios.crearConsumo.mockResolvedValue(consumoRow({ id: 55 }));
    inventario.crearMovimiento.mockRejectedValue(boom);

    await expect(service.registrarConsumo(1, { id_repuesto: 10, cantidad: 2 })).rejects.toBe(boom);
    expect(servicios.eliminarConsumo).toHaveBeenCalledWith(55);
  });
});

describe("ServicioService.actualizarConsumo", () => {
  it("swaps parts with an ENTRADA(old) + SALIDA(new) pair and re-prices", async () => {
    const { service, servicios, repuestos, inventario } = build();
    servicios.obtenerConsumoPorId.mockResolvedValue(consumoRow({ id: 5, id_repuesto: 10, cantidad: 2 }));
    repuestos.obtenerPorId.mockResolvedValue(repuestoRow({ id: 20, precio_venta: 80 }));
    servicios.actualizarConsumo.mockResolvedValue(consumoRow({ id: 5, id_repuesto: 20, precio_unitario: 80 }));

    await service.actualizarConsumo(5, { id_repuesto: 20 });

    expect(inventario.crearMovimiento).toHaveBeenNthCalledWith(1, {
      id_repuesto: 10,
      tipo: "ENTRADA",
      cantidad: 2,
      motivo: "Cambio de repuesto en consumo 5",
    });
    expect(inventario.crearMovimiento).toHaveBeenNthCalledWith(2, {
      id_repuesto: 20,
      tipo: "SALIDA",
      cantidad: 2,
      motivo: "Cambio de repuesto en consumo 5",
    });
    expect(servicios.actualizarConsumo).toHaveBeenCalledWith(5, {
      id_repuesto: 20,
      precio_unitario: 80,
    });
  });

  it("appends a SALIDA delta when the quantity grows (price stays frozen)", async () => {
    const { service, servicios, inventario } = build();
    servicios.obtenerConsumoPorId.mockResolvedValue(consumoRow({ id: 5, cantidad: 2, precio_unitario: 50 }));
    servicios.actualizarConsumo.mockResolvedValue(consumoRow({ id: 5, cantidad: 5 }));

    await service.actualizarConsumo(5, { cantidad: 5 });

    expect(inventario.crearMovimiento).toHaveBeenCalledWith({
      id_repuesto: 10,
      tipo: "SALIDA",
      cantidad: 3,
      motivo: "Ajuste de cantidad en consumo 5",
    });
    expect(servicios.actualizarConsumo).toHaveBeenCalledWith(5, { cantidad: 5 }); // no price key
  });

  it("appends an ENTRADA when the quantity shrinks", async () => {
    const { service, servicios, inventario } = build();
    servicios.obtenerConsumoPorId.mockResolvedValue(consumoRow({ id: 5, cantidad: 5 }));
    servicios.actualizarConsumo.mockResolvedValue(consumoRow({ id: 5, cantidad: 2 }));

    await service.actualizarConsumo(5, { cantidad: 2 });

    expect(inventario.crearMovimiento).toHaveBeenCalledWith({
      id_repuesto: 10,
      tipo: "ENTRADA",
      cantidad: 3,
      motivo: "Ajuste de cantidad en consumo 5",
    });
  });

  it("compensates the ENTRADA when the paired SALIDA fails", async () => {
    const { service, servicios, repuestos, inventario } = build();
    servicios.obtenerConsumoPorId.mockResolvedValue(consumoRow({ id: 5, id_repuesto: 10, cantidad: 2 }));
    repuestos.obtenerPorId.mockResolvedValue(repuestoRow({ id: 20, precio_venta: 80 }));
    const boom = new Error("SALIDA failed");
    inventario.crearMovimiento
      .mockResolvedValueOnce(undefined) // ENTRADA(old)
      .mockRejectedValueOnce(boom) // SALIDA(new)
      .mockResolvedValueOnce(undefined); // reversal SALIDA(old)

    await expect(service.actualizarConsumo(5, { id_repuesto: 20 })).rejects.toBe(boom);
    expect(inventario.crearMovimiento).toHaveBeenNthCalledWith(3, {
      id_repuesto: 10,
      tipo: "SALIDA",
      cantidad: 2,
      motivo: "Reversión por fallo al actualizar consumo 5",
    });
  });

  it("surfaces a 500 when the ledger was adjusted but the row update failed", async () => {
    const { service, servicios, inventario } = build();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    servicios.obtenerConsumoPorId.mockResolvedValue(consumoRow({ id: 5, cantidad: 2 }));
    servicios.actualizarConsumo.mockRejectedValue(new Error("update failed"));

    const error = await caught(() => service.actualizarConsumo(5, { cantidad: 5 }));

    expect(error.statusCode).toBe(500);
    expect(error.message).toContain("5");
    // The movement was written before the failed row update (deliberate order).
    expect(inventario.crearMovimiento).toHaveBeenCalled();
  });

  it("throws 404 when the new part does not exist", async () => {
    const { service, servicios, repuestos } = build();
    servicios.obtenerConsumoPorId.mockResolvedValue(consumoRow({ id: 5, id_repuesto: 10 }));
    repuestos.obtenerPorId.mockResolvedValue(null);

    expect((await caught(() => service.actualizarConsumo(5, { id_repuesto: 99 }))).statusCode).toBe(404);
  });

  it("refuses an update that would oversell the new part (409)", async () => {
    const { service, servicios, repuestos, inventario } = build();
    servicios.obtenerConsumoPorId.mockResolvedValue(consumoRow({ id: 5, id_repuesto: 10, cantidad: 2 }));
    repuestos.obtenerPorId.mockResolvedValue(repuestoRow({ id: 20, precio_venta: 80 }));
    inventario.stockDeRepuesto.mockResolvedValue(1);

    expect((await caught(() => service.actualizarConsumo(5, { id_repuesto: 20 }))).statusCode).toBe(409);
  });
});

describe("ServicioService: tope de cantidad por orden (cantidad_maxima)", () => {
  it("acepta una cantidad grande cuando el repuesto no tiene tope", async () => {
    const { service, servicios, repuestos, inventario } = build();
    repuestos.obtenerPorId.mockResolvedValue(repuestoRow({ cantidad_maxima: null }));
    inventario.stockDeRepuesto.mockResolvedValue(1000);
    servicios.crearConsumo.mockResolvedValue(consumoRow({ cantidad: 999 }));

    await service.registrarConsumo(1, { id_repuesto: 10, cantidad: 999 });

    expect(servicios.crearConsumo).toHaveBeenCalled();
    expect(inventario.crearMovimiento).toHaveBeenCalled();
  });

  it("acepta una cantidad por debajo del tope", async () => {
    const { service, servicios, repuestos } = build();
    repuestos.obtenerPorId.mockResolvedValue(repuestoRow({ cantidad_maxima: 4 }));
    servicios.crearConsumo.mockResolvedValue(consumoRow({ cantidad: 2 }));

    await expect(service.registrarConsumo(1, { id_repuesto: 10, cantidad: 2 })).resolves.toBeDefined();
    expect(servicios.crearConsumo).toHaveBeenCalled();
  });

  it("acepta EXACTAMENTE el tope (el borde no es off-by-one)", async () => {
    const { service, servicios, repuestos } = build();
    repuestos.obtenerPorId.mockResolvedValue(repuestoRow({ cantidad_maxima: 4 }));
    servicios.crearConsumo.mockResolvedValue(consumoRow({ cantidad: 4 }));

    await expect(service.registrarConsumo(1, { id_repuesto: 10, cantidad: 4 })).resolves.toBeDefined();
    expect(servicios.crearConsumo).toHaveBeenCalled();
  });

  it("rechaza con 409 cuando se pasa por uno y no mueve stock", async () => {
    const { service, servicios, repuestos, inventario } = build();
    repuestos.obtenerPorId.mockResolvedValue(repuestoRow({ cantidad_maxima: 4 }));

    const error = await caught(() => service.registrarConsumo(1, { id_repuesto: 10, cantidad: 5 }));

    expect(error.statusCode).toBe(409);
    expect(error.message).toContain("4");
    expect(error.message).toContain("Filtro");
    // La regla corre ANTES de escribir: ni consumo ni movimiento.
    expect(servicios.crearConsumo).not.toHaveBeenCalled();
    expect(inventario.crearMovimiento).not.toHaveBeenCalled();
  });

  it("rechaza la segunda línea cuando el TOTAL de la orden supera el tope (acumulado)", async () => {
    const { service, servicios, repuestos, inventario } = build();
    repuestos.obtenerPorId.mockResolvedValue(repuestoRow({ cantidad_maxima: 4 }));
    // Ya hay 2 unidades del mismo repuesto en la orden; sumarle 3 daría 5 > 4.
    servicios.listarConsumos.mockResolvedValue([
      consumoRow({ id: 1, id_repuesto: 10, cantidad: 2 }),
    ]);

    const error = await caught(() => service.registrarConsumo(1, { id_repuesto: 10, cantidad: 3 }));

    expect(error.statusCode).toBe(409);
    expect(error.details.join(" ")).toContain("2"); // ya usado
    expect(servicios.crearConsumo).not.toHaveBeenCalled();
    expect(inventario.crearMovimiento).not.toHaveBeenCalled();
  });

  it("actualizarConsumo: re-guardar la MISMA cantidad en una línea al tope está permitido", async () => {
    const { service, servicios, repuestos, inventario } = build();
    servicios.obtenerConsumoPorId.mockResolvedValue(consumoRow({ id: 5, id_repuesto: 10, cantidad: 4 }));
    repuestos.obtenerPorId.mockResolvedValue(repuestoRow({ cantidad_maxima: 4, precio_venta: 50 }));
    servicios.actualizarConsumo.mockResolvedValue(consumoRow({ id: 5, cantidad: 4 }));

    await service.actualizarConsumo(5, { cantidad: 4 });

    // Sin cambio de cantidad ni de repuesto: no hay movimiento ni rechazo.
    expect(inventario.crearMovimiento).not.toHaveBeenCalled();
    expect(servicios.actualizarConsumo).toHaveBeenCalledWith(5, { cantidad: 4 });
  });

  it("actualizarConsumo: subir la cantidad al tope exacto está permitido (excluye la propia línea)", async () => {
    const { service, servicios, repuestos, inventario } = build();
    servicios.obtenerConsumoPorId.mockResolvedValue(consumoRow({ id: 5, id_repuesto: 10, cantidad: 2 }));
    repuestos.obtenerPorId.mockResolvedValue(repuestoRow({ cantidad_maxima: 4, precio_venta: 50 }));
    // La única línea es la que se edita: sin excluirla, 2 + 4 = 6 > 4.
    servicios.listarConsumos.mockResolvedValue([
      consumoRow({ id: 5, id_repuesto: 10, cantidad: 2 }),
    ]);
    servicios.actualizarConsumo.mockResolvedValue(consumoRow({ id: 5, cantidad: 4 }));

    await service.actualizarConsumo(5, { cantidad: 4 });

    expect(inventario.crearMovimiento).toHaveBeenCalledWith({
      id_repuesto: 10,
      tipo: "SALIDA",
      cantidad: 2,
      motivo: "Ajuste de cantidad en consumo 5",
    });
  });

  it("actualizarConsumo: rechaza con 409 al subir la cantidad más allá del tope sin mover stock", async () => {
    const { service, servicios, repuestos, inventario } = build();
    servicios.obtenerConsumoPorId.mockResolvedValue(consumoRow({ id: 5, id_repuesto: 10, cantidad: 2 }));
    repuestos.obtenerPorId.mockResolvedValue(repuestoRow({ cantidad_maxima: 4, precio_venta: 50 }));
    servicios.listarConsumos.mockResolvedValue([
      consumoRow({ id: 5, id_repuesto: 10, cantidad: 2 }),
    ]);

    const error = await caught(() => service.actualizarConsumo(5, { cantidad: 9 }));

    expect(error.statusCode).toBe(409);
    expect(inventario.crearMovimiento).not.toHaveBeenCalled();
    expect(servicios.actualizarConsumo).not.toHaveBeenCalled();
  });

  it("actualizarConsumo: al cambiar de repuesto se evalúa el tope del repuesto NUEVO", async () => {
    const { service, servicios, repuestos, inventario } = build();
    servicios.obtenerConsumoPorId.mockResolvedValue(consumoRow({ id: 5, id_repuesto: 10, cantidad: 2 }));
    // El repuesto nuevo (20) tiene tope 1: pedir 2 debe rechazarse.
    repuestos.obtenerPorId.mockResolvedValue(repuestoRow({ id: 20, cantidad_maxima: 1, precio_venta: 80 }));

    const error = await caught(() => service.actualizarConsumo(5, { id_repuesto: 20 }));

    expect(error.statusCode).toBe(409);
    expect(inventario.crearMovimiento).not.toHaveBeenCalled();
    expect(servicios.actualizarConsumo).not.toHaveBeenCalled();
  });

  it("actualizarConsumo: el tope del repuesto nuevo suma las otras líneas de la orden", async () => {
    const { service, servicios, repuestos, inventario } = build();
    servicios.obtenerConsumoPorId.mockResolvedValue(consumoRow({ id: 5, id_repuesto: 10, cantidad: 1 }));
    repuestos.obtenerPorId.mockResolvedValue(repuestoRow({ id: 20, cantidad_maxima: 4, precio_venta: 80 }));
    // Otra línea ya consume 4 del repuesto 20; sumar 1 del swap daría 5 > 4.
    servicios.listarConsumos.mockResolvedValue([
      consumoRow({ id: 5, id_repuesto: 10, cantidad: 1 }),
      consumoRow({ id: 6, id_repuesto: 20, cantidad: 4 }),
    ]);

    const error = await caught(() => service.actualizarConsumo(5, { id_repuesto: 20 }));

    expect(error.statusCode).toBe(409);
    expect(inventario.crearMovimiento).not.toHaveBeenCalled();
  });

  it("no intenta validar el tope cuando el repuesto no existe (el 404 manda)", async () => {
    const { service, servicios, repuestos } = build();
    servicios.obtenerConsumoPorId.mockResolvedValue(consumoRow({ id: 5, id_repuesto: 10, cantidad: 2 }));
    repuestos.obtenerPorId.mockResolvedValue(null);

    expect((await caught(() => service.actualizarConsumo(5, { id_repuesto: 99 }))).statusCode).toBe(404);
    expect(servicios.listarConsumos).not.toHaveBeenCalled();
  });
});

describe("ServicioService.eliminarConsumo", () => {
  it("appends a compensating ENTRADA for the removed line", async () => {
    const { service, servicios, inventario } = build();
    servicios.obtenerConsumoPorId.mockResolvedValue(consumoRow({ id: 5, id_repuesto: 10, cantidad: 4 }));

    await service.eliminarConsumo(5);

    expect(servicios.eliminarConsumo).toHaveBeenCalledWith(5);
    expect(inventario.crearMovimiento).toHaveBeenCalledWith({
      id_repuesto: 10,
      tipo: "ENTRADA",
      cantidad: 4,
      motivo: "Reversión por eliminación de consumo 5",
    });
  });

  it("answers 500 when the line was deleted but stock could not be restored", async () => {
    const { service, servicios, inventario } = build();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    servicios.obtenerConsumoPorId.mockResolvedValue(consumoRow({ id: 5 }));
    inventario.crearMovimiento.mockRejectedValue(new Error("ledger down"));

    const error = await caught(() => service.eliminarConsumo(5));

    expect(error.statusCode).toBe(500);
    expect(error.message).toContain("5");
  });

  it("throws 404 when the line does not exist", async () => {
    const { service, servicios } = build();
    servicios.obtenerConsumoPorId.mockResolvedValue(null);

    expect((await caught(() => service.eliminarConsumo(5))).statusCode).toBe(404);
  });
});

describe("ServicioService.eliminar (whole order)", () => {
  it("removes each consumption line and then the order", async () => {
    const { service, servicios } = build();
    servicios.obtenerPorId.mockResolvedValue(servicioRow());
    servicios.obtenerConsumoPorId.mockResolvedValue(consumoRow({ id: 3 }));
    servicios.listarConsumos.mockResolvedValue([consumoRow({ id: 3 }), consumoRow({ id: 4 })]);

    await service.eliminar(1);

    expect(servicios.eliminarConsumo).toHaveBeenNthCalledWith(1, 3);
    expect(servicios.eliminarConsumo).toHaveBeenNthCalledWith(2, 4);
    expect(servicios.eliminar).toHaveBeenCalledWith(1);
  });

  // QA-FINDING (fixed): `eliminar` used to call the REPOSITORY method
  // `this.servicios.eliminarConsumo` directly, bypassing the service method that
  // writes the compensating movement, so deleting a whole order lost stock.
  // Now each line goes through `this.eliminarConsumo` and the ledger is restored.
  it("restores the stock of every consumed part via service-level eliminarConsumo", async () => {
    const { service, servicios, inventario } = build();
    servicios.obtenerPorId.mockResolvedValue(servicioRow());
    servicios.obtenerConsumoPorId
      .mockResolvedValueOnce(consumoRow({ id: 3, id_repuesto: 10, cantidad: 4 }))
      .mockResolvedValueOnce(consumoRow({ id: 4, id_repuesto: 11, cantidad: 2 }));
    servicios.listarConsumos.mockResolvedValue([
      consumoRow({ id: 3, id_repuesto: 10, cantidad: 4 }),
      consumoRow({ id: 4, id_repuesto: 11, cantidad: 2 }),
    ]);

    await service.eliminar(1);

    expect(inventario.crearMovimiento).toHaveBeenNthCalledWith(1, {
      id_repuesto: 10,
      tipo: "ENTRADA",
      cantidad: 4,
      motivo: "Reversión por eliminación de consumo 3",
    });
    expect(inventario.crearMovimiento).toHaveBeenNthCalledWith(2, {
      id_repuesto: 11,
      tipo: "ENTRADA",
      cantidad: 2,
      motivo: "Reversión por eliminación de consumo 4",
    });
  });
});

describe("ServicioService.listarConsumos", () => {
  it("checks the order exists before returning its lines", async () => {
    const { service, servicios } = build();
    servicios.obtenerPorId.mockResolvedValue(null);

    expect((await caught(() => service.listarConsumos(9))).statusCode).toBe(404);
  });
});

describe("ServicioService.concluir", () => {
  const admin = { userId: "u-1", email: "admin@taller.com", role: "ADMIN" };

  it("throws 404 when the order does not exist", async () => {
    const { service, servicios } = build();
    servicios.obtenerPorId.mockResolvedValue(null);

    const error = await caught(() => service.concluir(9, admin as never));

    expect(error.statusCode).toBe(404);
    expect(servicios.actualizar).not.toHaveBeenCalled();
  });

  it("throws 409 when the order is already concluded", async () => {
    const { service, servicios } = build();
    servicios.obtenerPorId.mockResolvedValue(servicioRow({ concluido_at: "2026-05-02T10:00:00Z" }));

    const error = await caught(() => service.concluir(1, admin as never));

    expect(error.statusCode).toBe(409);
    expect(error.message).toBe("La orden de servicio ya está concluida");
    expect(servicios.actualizar).not.toHaveBeenCalled();
  });

  it("stamps the closure with the clock and the caller's email", async () => {
    const { service, servicios } = build();
    servicios.obtenerPorId.mockResolvedValue(servicioRow({ concluido_at: null }));
    servicios.actualizar.mockResolvedValue(servicioRow({ concluido_at: "2026-05-02T12:00:00Z" }));

    await service.concluir(1, admin as never);

    expect(servicios.actualizar).toHaveBeenCalledWith(1, {
      concluido_at: expect.any(String),
      concluido_por: "admin@taller.com",
    });
  });

  it("falls back to the user id when the caller has no email", async () => {
    const { service, servicios } = build();
    servicios.obtenerPorId.mockResolvedValue(servicioRow({ concluido_at: null }));

    await service.concluir(1, { userId: "u-7", email: null, role: "ADMIN" } as never);

    expect(servicios.actualizar).toHaveBeenCalledWith(1, {
      concluido_at: expect.any(String),
      concluido_por: "u-7",
    });
  });
});

describe("ServicioService.reabrir", () => {
  it("throws 404 when the order does not exist", async () => {
    const { service, servicios } = build();
    servicios.obtenerPorId.mockResolvedValue(null);

    expect((await caught(() => service.reabrir(9))).statusCode).toBe(404);
    expect(servicios.actualizar).not.toHaveBeenCalled();
  });

  it("throws 409 when the order is still open", async () => {
    const { service, servicios } = build();
    servicios.obtenerPorId.mockResolvedValue(servicioRow({ concluido_at: null }));

    const error = await caught(() => service.reabrir(1));

    expect(error.statusCode).toBe(409);
    expect(error.message).toBe("La orden de servicio no está concluida");
    expect(servicios.actualizar).not.toHaveBeenCalled();
  });

  it("clears both closure columns so the history does not lie", async () => {
    const { service, servicios } = build();
    servicios.obtenerPorId.mockResolvedValue(
      servicioRow({ concluido_at: "2026-05-02T10:00:00Z", concluido_por: "admin@taller.com" })
    );
    servicios.actualizar.mockResolvedValue(servicioRow({ concluido_at: null, concluido_por: null }));

    await service.reabrir(1);

    expect(servicios.actualizar).toHaveBeenCalledWith(1, {
      concluido_at: null,
      concluido_por: null,
    });
  });
});

describe("Órdenes concluidas: congelado de mutaciones", () => {
  function buildConcluida() {
    const ctx = build();
    ctx.servicios.obtenerPorId.mockResolvedValue(
      servicioRow({ concluido_at: "2026-05-02T10:00:00Z", concluido_por: "admin@taller.com" })
    );
    ctx.servicios.obtenerConsumoPorId.mockResolvedValue(consumoRow({ id: 5 }));
    return ctx;
  }

  it("refuses to update a concluded order (409) before any other business rule", async () => {
    const { service, servicios } = buildConcluida();

    const error = await caught(() => service.actualizar(1, { mano_obra: 999 }));

    expect(error.statusCode).toBe(409);
    expect(error.message).toBe("La orden de servicio está concluida. Reabrila para modificarla.");
    expect(servicios.actualizar).not.toHaveBeenCalled();
  });

  it("refuses to delete a concluded order (409) without touching its lines", async () => {
    const { service, servicios } = buildConcluida();

    const error = await caught(() => service.eliminar(1));

    expect(error.statusCode).toBe(409);
    expect(servicios.listarConsumos).not.toHaveBeenCalled();
    expect(servicios.eliminar).not.toHaveBeenCalled();
  });

  it("refuses a consumption on a concluded order before moving any stock (409)", async () => {
    const { service, servicios, inventario } = buildConcluida();

    const error = await caught(() => service.registrarConsumo(1, { id_repuesto: 10, cantidad: 2 }));

    expect(error.statusCode).toBe(409);
    expect(servicios.crearConsumo).not.toHaveBeenCalled();
    expect(inventario.crearMovimiento).not.toHaveBeenCalled();
  });

  it("refuses to update a consumption of a concluded order (409) before the ledger moves", async () => {
    const { service, servicios, inventario } = buildConcluida();

    const error = await caught(() => service.actualizarConsumo(5, { cantidad: 9 }));

    expect(error.statusCode).toBe(409);
    expect(servicios.actualizarConsumo).not.toHaveBeenCalled();
    expect(inventario.crearMovimiento).not.toHaveBeenCalled();
  });

  it("refuses to delete a consumption of a concluded order (409) keeping its stock", async () => {
    const { service, servicios, inventario } = buildConcluida();

    const error = await caught(() => service.eliminarConsumo(5));

    expect(error.statusCode).toBe(409);
    expect(servicios.eliminarConsumo).not.toHaveBeenCalled();
    expect(inventario.crearMovimiento).not.toHaveBeenCalled();
  });

  it("keeps answering 404 for a missing consumption even when the order is concluded", async () => {
    const { service, servicios } = buildConcluida();
    servicios.obtenerConsumoPorId.mockResolvedValue(null);

    expect((await caught(() => service.eliminarConsumo(5))).statusCode).toBe(404);
  });

  it("lets every mutation through again after reabrir", async () => {
    const { service, servicios, inventario } = buildConcluida();

    await service.reabrir(1);
    expect(servicios.actualizar).toHaveBeenCalledWith(1, {
      concluido_at: null,
      concluido_por: null,
    });

    servicios.obtenerPorId.mockResolvedValue(servicioRow({ concluido_at: null }));
    servicios.actualizar.mockResolvedValue(servicioRow({ mano_obra: 300 }));

    await service.actualizar(1, { mano_obra: 300 });
    expect(servicios.actualizar).toHaveBeenLastCalledWith(1, { mano_obra: 300 });

    servicios.crearConsumo.mockResolvedValue(consumoRow({ cantidad: 2 }));
    await service.registrarConsumo(1, { id_repuesto: 10, cantidad: 2 });
    expect(inventario.crearMovimiento).toHaveBeenCalledTimes(1);
  });
});
