import { describe, expect, it, vi } from "vitest";

/**
 * Fake supabase-js chain for `ComentarioRepository.listarPublicos`.
 *
 * The repository builds: `from("comentario").select("*", { count: "exact" })
 * .order(...).order(...).range(...)` and awaits the last builder. Every chain
 * method returns the same thenable terminal so the shape of the awaited value
 * is controlled from one place.
 */
function fakeSupabase(options: {
  pageError: { code: string; message: string; details: string; hint: string } | null;
  total: number;
}) {
  const supabase = {
    from(_table: string) {
      return {
        select(_columns: string, queryOptions?: { count?: "exact" | "planned" | "estimated"; head?: boolean }) {
          const terminal = {
            then(resolve: (value: unknown) => void) {
              if (queryOptions?.head) {
                resolve({ data: null, count: options.total, error: null });
              } else {
                resolve({ data: null, count: null, error: options.pageError });
              }
            },
            order() {
              return terminal;
            },
            range() {
              return terminal;
            },
          };
          return terminal;
        },
      };
    },
  };
  return supabase;
}

const pgrst103 = {
  code: "PGRST103",
  message: "Requested range not satisfiable",
  details: "",
  hint: "",
};

// Single module-scope mock whose behavior is switched per test: `vi.mock` is
// hoisted above the repository import, so the only way to change the fake's
// answer between tests is to mutate holders that the factory closes over.
const driver = vi.hoisted(() => ({
  pageError: null as { code: string; message: string; details: string; hint: string } | null,
  total: 0,
}));

vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: () => fakeSupabase({ pageError: driver.pageError, total: driver.total }),
}));

import { ComentarioRepository } from "@/comentario/infrastructure/persistence/comentario.repository";

describe("ComentarioRepository.listarPublicos", () => {
  it("returns an empty page with the true total when the range starts past the last row (PGRST103)", async () => {
    driver.pageError = pgrst103;
    driver.total = 3;

    const repo = new ComentarioRepository();
    const pagina = await repo.listarPublicos({ rango: { from: 5, to: 9 } });

    expect(pagina).toEqual({ data: [], total: 3 });
  });

  it("rethrows any other PostgREST error instead of hiding it as an empty list", async () => {
    driver.pageError = { code: "PGRST900", message: "boom", details: "", hint: "" };
    driver.total = 0;

    const repo = new ComentarioRepository();

    await expect(repo.listarPublicos({ rango: { from: 5, to: 9 } })).rejects.toMatchObject({ code: "PGRST900" });
  });
});