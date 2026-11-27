import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Fake supabase-js chain for the two queries `VehiculoRepository.listar` issues
 * when a search term is present:
 *   1. `cliente` -> ids of the owners whose nombres/apellidos match;
 *   2. `vehiculo` -> the filtered, counted and ranged page.
 *
 * Every filter is recorded so the tests can assert that the search predicate is
 * applied BEFORE `.range()` - otherwise `count` would describe the whole table.
 */
type FilaId = { id: number };

type Estado = { tabla: string; filtros: string[] };

const driver = vi.hoisted(() => ({
  llamadas: [] as string[],
  filasCliente: [] as FilaId[],
  filasVehiculos: [] as unknown[],
  total: 0,
}));

function fakeSupabase() {
  function terminal(estado: Estado) {
    function filas(): unknown[] {
      return estado.tabla === "cliente" ? driver.filasCliente : driver.filasVehiculos;
    }

    const builder = {
      then(resolve: (value: unknown) => void, reject?: (reason: unknown) => void) {
        try {
          resolve({ data: filas(), count: driver.total, error: null });
        } catch (error) {
          reject?.(error);
        }
      },
      order(columna: string) {
        driver.llamadas.push(`order(${columna})`);
        return builder;
      },
      or(expresion: string) {
        driver.llamadas.push(`or(${expresion})`);
        estado.filtros.push(`or(${expresion})`);
        return builder;
      },
      in(columna: string, valores: unknown[]) {
        driver.llamadas.push(`in(${columna}=[${valores.join(",")}])`);
        estado.filtros.push(`in(${columna}=[${valores.join(",")}])`);
        return builder;
      },
      range(desde: number, hasta: number) {
        driver.llamadas.push(`range(${desde},${hasta})`);
        return builder;
      },
    };

    return builder;
  }

  return {
    from(tabla: string) {
      driver.llamadas.push(`from(${tabla})`);
      const estado: Estado = { tabla, filtros: [] };

      return {
        select(columnas: string, opciones?: unknown) {
          driver.llamadas.push(
            `select(${tabla}:${columnas}${opciones !== undefined ? `:${JSON.stringify(opciones)}` : ""})`
          );
          return terminal(estado);
        },
      };
    },
  };
}

vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: () => fakeSupabase(),
}));

import { VehiculoRepository } from "@/vehiculo/infrastructure/persistence/vehiculo.repository";

beforeEach(() => {
  driver.llamadas.length = 0;
  driver.filasCliente = [];
  driver.filasVehiculos = [];
  driver.total = 0;
});

describe("VehiculoRepository.listar (busqueda)", () => {
  it("matches a plate beyond page 1 and applies the window to the filtered set", async () => {
    driver.filasVehiculos = [{ id: 12, placa: "ABC999", id_cliente: 7 }];
    driver.total = 1;

    const resultado = await new VehiculoRepository().listar({ from: 10, to: 19 }, "ABC");

    expect(driver.llamadas).toContain("or(placa.ilike.%ABC%)");
    expect(driver.llamadas).toContain("range(10,19)");
    expect(driver.llamadas.indexOf("or(placa.ilike.%ABC%)")).toBeLessThan(
      driver.llamadas.indexOf("range(10,19)")
    );
    expect(resultado.data).toEqual([{ id: 12, placa: "ABC999", id_cliente: 7 }]);
  });

  it("resolves owner ids from nombres and apellidos, then matches id_cliente", async () => {
    driver.filasCliente = [{ id: 3 }, { id: 4 }];
    driver.filasVehiculos = [{ id: 21, placa: "XYZ123", id_cliente: 4 }];
    driver.total = 1;

    await new VehiculoRepository().listar(undefined, "Ana");

    expect(driver.llamadas).toContain(
      "or(nombres.ilike.%Ana%,apellidos.ilike.%Ana%)"
    );
    expect(driver.llamadas).toContain("or(placa.ilike.%Ana%,id_cliente.in.(3,4))");
  });

  it("combines plate and owner matches in one OR predicate", async () => {
    driver.filasCliente = [{ id: 8 }];

    await new VehiculoRepository().listar(undefined, "Lucas");

    expect(driver.llamadas).toContain(
      "or(placa.ilike.%Lucas%,id_cliente.in.(8))"
    );
  });

  it("returns the exact filtered count, not the page length", async () => {
    driver.filasVehiculos = [{ id: 31, placa: "ABC001" }];
    driver.total = 4;

    const resultado = await new VehiculoRepository().listar({ from: 0, to: 9 }, "ABC");

    expect(resultado.total).toBe(4);
  });

  it("keeps the unfiltered query when the term is blank", async () => {
    driver.filasVehiculos = [{ id: 1 }, { id: 2 }];
    driver.total = 2;

    const resultado = await new VehiculoRepository().listar({ from: 0, to: 9 }, "   ");

    expect(driver.llamadas.some((llamada) => llamada.startsWith("or("))).toBe(false);
    expect(driver.llamadas).not.toContain("from(cliente)");
    expect(driver.llamadas).toContain("order(id)");
    expect(driver.llamadas).toContain("range(0,9)");
    expect(resultado.total).toBe(2);
  });

  it("keeps the unfiltered query when the term is absent", async () => {
    await new VehiculoRepository().listar({ from: 0, to: 9 });

    expect(driver.llamadas.some((llamada) => llamada.startsWith("or("))).toBe(false);
    expect(driver.llamadas).toContain("from(vehiculo)");
    expect(driver.llamadas).not.toContain("from(cliente)");
  });

  it("paginates inside the filtered set with a non-zero offset", async () => {
    driver.filasCliente = [{ id: 5 }];
    driver.filasVehiculos = [{ id: 41, placa: "ZZZ999", id_cliente: 5 }];
    driver.total = 7;

    const resultado = await new VehiculoRepository().listar({ from: 10, to: 19 }, "Maria");

    expect(driver.llamadas).toContain("or(placa.ilike.%Maria%,id_cliente.in.(5))");
    expect(driver.llamadas.indexOf("or(placa.ilike.%Maria%,id_cliente.in.(5))")).toBeLessThan(
      driver.llamadas.indexOf("range(10,19)")
    );
    expect(resultado.data).toEqual([{ id: 41, placa: "ZZZ999", id_cliente: 5 }]);
    expect(resultado.total).toBe(7);
  });

  it("omits id_cliente.in() entirely when no owner matches", async () => {
    driver.filasCliente = [];

    await new VehiculoRepository().listar({ from: 0, to: 9 }, "ZZZ");

    expect(driver.llamadas).toContain("or(placa.ilike.%ZZZ%)");
    expect(driver.llamadas.some((llamada) => llamada.includes("id_cliente.in."))).toBe(false);
  });

  it("escapes LIKE wildcards and the comma that separates OR conditions", async () => {
    await new VehiculoRepository().listar(undefined, "50%_x, y");

    expect(driver.llamadas).toContain(
      "or(nombres.ilike.%50\\%\\_x\\, y%,apellidos.ilike.%50\\%\\_x\\, y%)"
    );
    expect(driver.llamadas).toContain("or(placa.ilike.%50\\%\\_x\\, y%)");
  });
});
