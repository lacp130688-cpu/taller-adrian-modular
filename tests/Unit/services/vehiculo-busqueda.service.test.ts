import { describe, expect, it, vi } from "vitest";

import type { VehiculoConHistorial } from "@/vehiculo/infrastructure/persistence/vehiculo.repository";
import type { VehiculoRow } from "@/lib/supabase/types";
import type { VehiculoPuerto } from "@/vehiculo/application/use-cases/vehiculo.service";
import { VehiculoService } from "@/vehiculo/application/use-cases/vehiculo.service";
import type { AlmacenamientoFotosPort } from "@/vehiculo/domain/ports/vehiculo";
import type { ClienteRepository } from "@/cliente/infrastructure/persistence/cliente.repository";

const fila: VehiculoRow = {
  id: 12,
  id_cliente: 7,
  placa: "ABC999",
  marca: null,
  modelo: null,
  anio: null,
  color: null,
  foto_url: null,
  created_at: "2026-01-01T00:00:00.000Z",
};

function build() {
  const vehiculos = {
    listar: vi.fn().mockResolvedValue({ data: [], total: 0 }),
    listarPorCliente: vi.fn().mockResolvedValue({ data: [fila], total: 1 }),
    obtenerPorId: vi.fn().mockResolvedValue(fila),
    obtenerPorPlaca: vi.fn().mockResolvedValue(null),
    obtenerPorCliente: vi.fn().mockResolvedValue([fila]),
    crear: vi.fn().mockResolvedValue(fila),
    actualizar: vi.fn().mockResolvedValue(fila),
    eliminar: vi.fn().mockResolvedValue(true),
    obtenerConHistorial: vi.fn().mockResolvedValue({
      vehiculo: fila,
      citas: [],
      servicios: [],
      consumos: [],
    } satisfies VehiculoConHistorial),
  } satisfies VehiculoPuerto;
  const service = new VehiculoService(vehiculos, {} as ClienteRepository, {} as AlmacenamientoFotosPort);

  return { service, vehiculos };
}

const paginacion = { from: 10, to: 19, limit: 10, offset: 10 };

describe("VehiculoService.listar (busqueda)", () => {
  it("forwards the term together with the page window", async () => {
    const { service, vehiculos } = build();

    await service.listar(paginacion, "ABC");

    expect(vehiculos.listar).toHaveBeenCalledWith({ from: 10, to: 19 }, "ABC");
  });

  it("forwards an absent term as undefined", async () => {
    const { service, vehiculos } = build();

    await service.listar(paginacion);

    expect(vehiculos.listar).toHaveBeenCalledWith({ from: 10, to: 19 }, undefined);
  });
});
