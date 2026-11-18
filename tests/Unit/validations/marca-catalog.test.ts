import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { MARCAS_VEHICULO } from "@/lib/validations/reglas";

/**
 * The make catalog lives in two places:
 *   1. the zod catalog  -> MARCAS_VEHICULO (source of truth),
 *   2. the `<option>` lists of the frontend `<select>`s.
 *
 * It also lives in a THIRD place that no test can police: the database. But
 * there is deliberately NO database constraint for `marca`, because the owner
 * can escape the list with "Otra marca..." - the list is a suggestion, not a
 * closed vocabulary. What the backend guarantees is the CANONICAL SPELLING of
 * a known make (`canonizarMarcaVehiculo`), which is covered in `reglas.test.ts`.
 *
 * This test fails if the HTML options and the backend catalog drift apart.
 */

const path = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const read = (rel: string) => readFileSync(path(rel), "utf8");

/** The escape option every make select ends with. */
const OTRA_MARCA = "Otra marca";

const PAGES: ReadonlyArray<readonly [string, readonly string[]]> = [
  ["../../../Views/admin.html", ["vehiculo-marca"]],
  ["../../../Views/citas.html", ["veh-marca", "edit-marca"]],
];

/** Non-empty option values of the `<select id="...">` in an HTML document. */
const selectValues = (html: string, id: string): string[] | null => {
  const m = html.match(new RegExp(`<select[^>]*id="${id}"[^>]*>([\\s\\S]*?)</select>`));
  if (!m) return null;
  return Array.from(m[1].matchAll(/<option value="([^"]*)"/g), (x) => x[1]).filter(
    (v) => v !== ""
  );
};

describe("make catalog: zod == frontend", () => {
  it("has no duplicate entries", () => {
    expect(new Set(MARCAS_VEHICULO).size).toBe(MARCAS_VEHICULO.length);
  });

  it("offers the most common makes, including every make already in the database", () => {
    // These five are the makes the workshop has on record right now. If one
    // of them is missing from the catalog, an existing vehicle becomes
    // uneditable in the UI (it would fall back to "Otra marca" for no reason).
    for (const marca of ["Chevrolet", "Chrysler", "Land Rover", "Suzuki", "Volkswagen"]) {
      expect(MARCAS_VEHICULO).toContain(marca);
    }
  });

  for (const [page, ids] of PAGES) {
    it(`keeps the <select> options in sync with the catalog in ${page}`, () => {
      const html = read(page);
      for (const id of ids) {
        const values = selectValues(html, id);
        expect(values, `select #${id} not found in ${page}`).not.toBeNull();
        // The catalog plus the escape option, in the same order.
        expect(values).toEqual([...MARCAS_VEHICULO, OTRA_MARCA]);
      }
    });

    it(`ships the free-text input that the escape option reveals in ${page}`, () => {
      const html = read(page);
      for (const id of ids) {
        // `<select id="X">` must be paired with `<input id="X-otra">`.
        const inputId = `${id}-otra`;
        expect(html, `input #${inputId} not found in ${page}`).toContain(`id="${inputId}"`);
        // The input starts hidden: it only appears once "Otra marca" is picked.
        const m = html.match(new RegExp(`<input[^>]*id="${inputId}"[^>]*>`));
        expect(m, `input #${inputId} not found in ${page}`).not.toBeNull();
        expect(m?.[0]).toContain("hidden");
      }
    });
  }
});
