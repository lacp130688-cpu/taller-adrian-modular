import { describe, expect, it, vi } from "vitest";

/**
 * Fake supabase-js chain for `ServicioRepository.listar`.
 *
 * The repository builds `from("servicio_mecanico").select("*", { count })
 * .order(...).order(...)` and then appends the lifecycle predicate. Every chain
 * method returns the same thenable terminal, so both the recorded calls and the
 * awaited value are controlled from one place.
 */
function fakeSupabase(llamadas: string[]) {
  const terminal = {
    then(resolve: (value: unknown) => void) {
      resolve({ data: [], count: 0, error: null });
    },
    order(columna: string) {
      llamadas.push(`order(${columna})`);
      return terminal;
    },
    is(columna: string, valor: unknown) {
      llamadas.push(`is(${columna}=${String(valor)})`);
      return terminal;
    },
    eq(columna: string, valor: unknown) {
      llamadas.push(`eq(${columna}=${String(valor)})`);
      return terminal;
    },
    or(expresion: string) {
      llamadas.push(`or(${expresion})`);
      return terminal;
    },
    not(columna: string, operador: string, valor: unknown) {
      llamadas.push(`not(${columna} ${operador} ${String(valor)})`);
      return terminal;
    },
    range(desde: number, hasta: number) {
      llamadas.push(`range(${desde},${hasta})`);
      return terminal;
    },
  };

  return {
    from(_tabla: string) {
      return {
        select(_columnas: string, _opciones?: unknown) {
          return terminal;
        },
      };
    },
  };
}

// Single module-scope mock whose recordings are read per test: `vi.mock` is
// hoisted above the repository import, so a holder closed over by the factory
// is the only way to reach the fake from here.
const driver = vi.hoisted(() => ({ llamadas: [] as string[] }));

vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: () => fakeSupabase(driver.llamadas),
}));

import { ServicioRepository } from "@/servicio/infrastructure/persistence/servicio.repository";

function listarCon(estado?: "pendiente" | "atendida" | "concluida") {
  driver.llamadas = [];
  const repo = new ServicioRepository();
  return repo.listar(undefined, estado).then(() => driver.llamadas);
}

describe("ServicioRepository.listar (filtro de estado)", () => {
  it("filtra pendientes: concluido_at nulo y ninguna carga de trabajo", async () => {
    const llamadas = await listarCon("pendiente");

    expect(llamadas).toContain("is(concluido_at=null)");
    expect(llamadas).toContain("eq(mano_obra=0)");
    expect(llamadas).toContain("eq(tiempo_trabajo=0)");
  });

  it("filtra atendidas: abiertas y con al menos una cifra de trabajo cargada", async () => {
    const llamadas = await listarCon("atendida");

    expect(llamadas).toContain("is(concluido_at=null)");
    expect(llamadas).toContain("or(mano_obra.gt.0,tiempo_trabajo.gt.0)");
    // "atendida" nunca puede mezclar órdenes cerradas: solo una condición or.
    expect(llamadas.filter((c) => c.startsWith("or("))).toHaveLength(1);
  });

  it("filtra concluidas: solo órdenes con concluido_at con valor", async () => {
    const llamadas = await listarCon("concluida");

    expect(llamadas).toContain("not(concluido_at is null)");
    expect(llamadas.some((c) => c.startsWith("eq(mano_obra") || c.startsWith("or("))).toBe(false);
  });

  it("sin estado no agrega ningún predicado de ciclo de vida", async () => {
    const llamadas = await listarCon(undefined);

    expect(llamadas.some((c) => c.startsWith("is(") || c.startsWith("eq(") || c.startsWith("or(") || c.startsWith("not("))).toBe(
      false
    );
  });
});
