import { describe, expect, it, vi } from "vitest";

import { ConsultarStock } from "@/inventario/application/use-cases/consultar-stock";
import type { MovimientoFila, RepuestoFila } from "@/inventario/domain/entities/repuesto-inventario";
import type { InventarioRepositoryPort, LecturaInventarioPort, LecturaRepuestosPort, RepuestoRepositoryPort } from "@/inventario/domain/ports/repuesto-inventario";
import { SupabaseInventarioRepository, SupabaseRepuestoRepository } from "@/inventario/infrastructure/repositories/supabase-repuesto-inventario.adapter";
import { InventarioService, type InventarioPuerto } from "@/inventario/application/use-cases/inventario.service";
import { RepuestoService, type RepuestoPuerto } from "@/inventario/application/use-cases/repuesto.service";

const repuesto: RepuestoFila = {
  id: 10, nombre: "Filtro", tipo: "FILTROS", marca: null, nro_parte: null,
  tamano: null, modelo_aplica: null, unidad_medida: null, stock_minimo: 2,
  precio_compra: 10, precio_venta: 50, cantidad_maxima: null,
  created_at: "2026-01-01T00:00:00Z",
};
const otro: RepuestoFila = { ...repuesto, id: 11, nombre: "Aceite", tipo: "ACEITES_LUBRICANTES" };
const movimiento: MovimientoFila = {
  id: 1, id_repuesto: 10, tipo: "ENTRADA", cantidad: 5,
  fecha: "2026-01-02T00:00:00Z", motivo: null, created_at: "2026-01-02T00:00:00Z",
};
const pagina = { data: [repuesto], total: 1 };
const ledger = { repuestos: pagina, movimientos: [{ id_repuesto: 10, tipo: "ENTRADA" as const, cantidad: 5 }] };

/** Compile-time contracts: every double must expose the methods its service uses. */
function crearRepuestos() {
  return {
    listar: vi.fn().mockResolvedValue(pagina),
    obtenerPorId: vi.fn().mockResolvedValue(repuesto),
    obtenerPorNombre: vi.fn().mockResolvedValue(null),
    crear: vi.fn().mockResolvedValue(repuesto),
    actualizar: vi.fn().mockResolvedValue(repuesto),
    eliminar: vi.fn().mockResolvedValue(true),
    listarMovimientos: vi.fn().mockResolvedValue([movimiento]),
  } satisfies RepuestoPuerto;
}
function crearInventario() {
  return {
    listarMovimientos: vi.fn().mockResolvedValue({ data: [movimiento], total: 1 }),
    crearMovimiento: vi.fn().mockResolvedValue(movimiento),
    stockDeRepuesto: vi.fn().mockResolvedValue(5),
    listarRepuestosConStock: vi.fn().mockResolvedValue(ledger),
  } satisfies InventarioPuerto;
}

describe("Repuesto and inventario port contracts", () => {
  it("forwards a filtered catalogue page through the adapter", async () => {
    const doble = crearRepuestos();
    const adaptador = new SupabaseRepuestoRepository(doble) satisfies RepuestoRepositoryPort;
    const obtenida = await adaptador.listar({ from: 0, to: 9 }, "FILTROS");
    expect(obtenida).toEqual(pagina);
    expect(doble.listar).toHaveBeenCalledWith({ from: 0, to: 9 }, "FILTROS");
  });

  it("reads a different catalogue page through the read view", async () => {
    const doble = crearRepuestos();
    doble.listar.mockResolvedValueOnce({ data: [otro], total: 2 });
    const lectura: LecturaRepuestosPort = new SupabaseRepuestoRepository(doble);
    expect(await lectura.obtenerPorId(11)).toEqual(repuesto);
    expect(await new RepuestoService(doble).listar({ from: 10, to: 19, limit: 10, offset: 10 }))
      .toEqual({ data: [otro], total: 2 });
    expect(doble.listar).toHaveBeenCalledWith({ from: 10, to: 19 }, undefined);
  });

  it("derives one part's balance through the stock use case", async () => {
    const doble = crearInventario();
    const casoDeUso = new ConsultarStock(new SupabaseInventarioRepository(doble) satisfies LecturaInventarioPort);
    expect(await casoDeUso.deRepuesto(10)).toBe(5);
    doble.stockDeRepuesto.mockResolvedValueOnce(1);
    expect(await casoDeUso.deRepuesto(11)).toBe(1);
    expect(doble.stockDeRepuesto).toHaveBeenNthCalledWith(1, 10);
    expect(doble.stockDeRepuesto).toHaveBeenNthCalledWith(2, 11);
  });

  it("builds the inventory snapshot byte-for-byte through the use case", async () => {
    const doble = crearInventario();
    const casoDeUso = new ConsultarStock(doble);
    expect(await casoDeUso.catalogoConLedger()).toEqual(ledger);
    expect(await new InventarioService(doble, crearRepuestos()).listar()).toEqual([{
      id_repuesto: 10, nombre: "Filtro", tipo: "FILTROS", marca: null, unidad_medida: null,
      stock_minimo: 2, precio_compra: 10, precio_venta: 50, stock_actual: 5, stock_bajo: false,
    }]);
  });

  it("forwards movement filters and writes without a coercion", async () => {
    const doble = crearInventario();
    const adaptador = new SupabaseInventarioRepository(doble) satisfies InventarioRepositoryPort;
    const filtro = { rango: { from: 0, to: 9 }, idRepuesto: 10 };
    expect(await adaptador.listarMovimientos(filtro)).toEqual({ data: [movimiento], total: 1 });
    expect(await adaptador.crearMovimiento({ id_repuesto: 10, tipo: "ENTRADA", cantidad: 5 })).toEqual(movimiento);
    expect(doble.listarMovimientos).toHaveBeenCalledWith(filtro);
    expect(doble.crearMovimiento).toHaveBeenCalledWith({ id_repuesto: 10, tipo: "ENTRADA", cantidad: 5 });
  });

  it("keeps the single-part stock and its low-stock flag byte-stable", async () => {
    const inventario = crearInventario();
    const repuestos = crearRepuestos();
    const servicio = new InventarioService(inventario, repuestos);
    expect(await servicio.stockRepuesto(10)).toEqual({
      id_repuesto: 10, nombre: "Filtro", tipo: "FILTROS", marca: null, unidad_medida: null,
      stock_minimo: 2, precio_compra: 10, precio_venta: 50, stock_actual: 5, stock_bajo: false,
    });
    inventario.stockDeRepuesto.mockResolvedValueOnce(1);
    repuestos.obtenerPorId.mockResolvedValueOnce(repuesto);
    expect((await servicio.stockRepuesto(10)).stock_bajo).toBe(true);
  });

  it("derives a mixed ledger into a low-stock snapshot through the same port", async () => {
    const doble = crearInventario();
    doble.listarRepuestosConStock.mockResolvedValueOnce({
      repuestos: { data: [{ ...repuesto, stock_minimo: 4 }], total: 1 },
      movimientos: [
        { id_repuesto: 10, tipo: "ENTRADA", cantidad: 5 },
        { id_repuesto: 10, tipo: "SALIDA", cantidad: 2 },
      ],
    });
    const fichas = await new InventarioService(doble, crearRepuestos()).listar();
    expect(fichas).toEqual([{
      id_repuesto: 10, nombre: "Filtro", tipo: "FILTROS", marca: null, unidad_medida: null,
      stock_minimo: 4, precio_compra: 10, precio_venta: 50, stock_actual: 3, stock_bajo: true,
    }]);
    expect(doble.listarRepuestosConStock).toHaveBeenCalledOnce();
  });

  it("keeps the catalogue ledger response byte-stable after the port change", async () => {
    const repuestos = crearRepuestos();
    expect(await new RepuestoService(repuestos).listarMovimientos(10)).toEqual([movimiento]);
    expect(repuestos.obtenerPorId).toHaveBeenCalledWith(10);
    expect(repuestos.listarMovimientos).toHaveBeenCalledWith(10);
  });
});
