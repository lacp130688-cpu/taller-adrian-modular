import { describe, expect, it, vi } from "vitest";

import { VehiculoService } from "@/lib/services/vehiculo.service";
import type { ClienteRepository, StorageRepository, VehiculoRepository } from "@/lib/repositories";

function build() {
  const vehiculos = { listar: vi.fn().mockResolvedValue({ data: [], total: 0 }) };
  const service = new VehiculoService(
    vehiculos as unknown as VehiculoRepository,
    {} as ClienteRepository,
    {} as StorageRepository
  );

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
