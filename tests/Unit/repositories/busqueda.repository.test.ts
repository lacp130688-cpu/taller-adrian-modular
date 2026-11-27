import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Fake supabase-js chain, recording every filter so the tests can assert the
 * exact PostgREST expression the repository builds.
 *
 * `ilike` is present because the plate search uses it; `in` and `range` cover
 * the appointment filters the plate ids feed into.
 */
function fakeSupabase(llamadas: string[], filas: unknown[] = []) {
  const terminal = {
    then(resolve: (value: unknown) => void) {
      resolve({ data: filas, count: filas.length, error: null });
    },
    order(columna: string) {
      llamadas.push(`order(${columna})`);
      return terminal;
    },
    or(expresion: string) {
      llamadas.push(`or(${expresion})`);
      return terminal;
    },
    ilike(columna: string, patron: string) {
      llamadas.push(`ilike(${columna},${patron})`);
      return terminal;
    },
    eq(columna: string, valor: unknown) {
      llamadas.push(`eq(${columna}=${String(valor)})`);
      return terminal;
    },
    in(columna: string, valores: unknown[]) {
      llamadas.push(`in(${columna}=[${valores.join(",")}])`);
      return terminal;
    },
    range(desde: number, hasta: number) {
      llamadas.push(`range(${desde},${hasta})`);
      return terminal;
    },
  };

  return {
    from(tabla: string) {
      llamadas.push(`from(${tabla})`);
      return {
        select(_columnas: string, _opciones?: unknown) {
          return terminal;
        },
      };
    },
  };
}

const driver = vi.hoisted(() => ({ llamadas: [] as string[], filas: [] as unknown[] }));

vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: () => fakeSupabase(driver.llamadas, driver.filas),
}));

import { ClienteRepository } from "@/cliente/infrastructure/persistence/cliente.repository";
import { VehiculoRepository } from "@/vehiculo/infrastructure/persistence/vehiculo.repository";

beforeEach(() => {
  driver.llamadas.length = 0;
  driver.filas = [];
});

describe("ClienteRepository.listar (busqueda)", () => {
  it("builds a case-insensitive OR over nombres, apellidos and telefono", async () => {
    const repo = new ClienteRepository();

    await repo.listar(undefined, "juan");

    expect(driver.llamadas).toContain(
      "or(nombres.ilike.%juan%,apellidos.ilike.%juan%,telefono.ilike.%juan%)"
    );
  });

  it("escapes LIKE wildcards before they reach PostgREST", async () => {
    const repo = new ClienteRepository();

    await repo.listar(undefined, "50%");

    expect(driver.llamadas).toContain(
      "or(nombres.ilike.%50\\%%,apellidos.ilike.%50\\%%,telefono.ilike.%50\\%%)"
    );
  });

  it("escapes a comma, which would otherwise split the OR into extra conditions", async () => {
    const repo = new ClienteRepository();

    await repo.listar(undefined, "Perez, Juan");

    expect(driver.llamadas).toContain(
      "or(nombres.ilike.%Perez\\, Juan%,apellidos.ilike.%Perez\\, Juan%,telefono.ilike.%Perez\\, Juan%)"
    );
  });

  it("adds NO filter when the term is blank", async () => {
    // Without this the empty pattern `%%` would match every customer.
    const repo = new ClienteRepository();

    await repo.listar(undefined, "   ");

    expect(driver.llamadas.some((l) => l.startsWith("or("))).toBe(false);
  });

  it("adds NO filter when the term is absent", async () => {
    const repo = new ClienteRepository();

    await repo.listar(undefined);

    expect(driver.llamadas.some((l) => l.startsWith("or("))).toBe(false);
  });

  it("still applies the pagination window alongside the search", async () => {
    const repo = new ClienteRepository();

    await repo.listar({ from: 0, to: 49 }, "juan");

    expect(driver.llamadas).toContain("range(0,49)");
    expect(driver.llamadas).toContain(
      "or(nombres.ilike.%juan%,apellidos.ilike.%juan%,telefono.ilike.%juan%)"
    );
  });
});

describe("VehiculoRepository.idsPorPlacaParcial", () => {
  it("matches a plate FRAGMENT, not the whole plate", async () => {
    const repo = new VehiculoRepository();

    await repo.idsPorPlacaParcial("ABC");

    expect(driver.llamadas).toContain("ilike(placa,%ABC%)");
  });

  it("escapes the fragment", async () => {
    const repo = new VehiculoRepository();

    await repo.idsPorPlacaParcial("A%");

    expect(driver.llamadas).toContain("ilike(placa,%A\\%%)");
  });

  it("returns the ids of the matched rows", async () => {
    driver.filas = [{ id: 7 }, { id: 9 }];
    const repo = new VehiculoRepository();

    await expect(repo.idsPorPlacaParcial("ABC")).resolves.toEqual([7, 9]);
  });

  it("returns an empty array when nothing matches", async () => {
    driver.filas = [];
    const repo = new VehiculoRepository();

    await expect(repo.idsPorPlacaParcial("ZZZ")).resolves.toEqual([]);
  });
});
