import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { COLORES_VEHICULO } from "@/vehiculo/infrastructure/helpers/validations/vehiculo.validation";

/**
 * The color catalog necessarily lives in three places:
 *   1. the zod schema  -> COLORES_VEHICULO (source of truth),
 *   2. the SQL CHECK constraint in migration 0007,
 *   3. the `<option>` lists of the frontend `<select>`s.
 *
 * This test fails if any of them drifts. That single guard is what keeps junk
 * (`safafafa`) out of `color` on every layer at once.
 */

const path = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const read = (rel: string) => readFileSync(path(rel), "utf8");

const MIGRATION = "../../../database/migrations/0007_color_vehiculo_catalogo.sql";
const PAGES: ReadonlyArray<readonly [string, readonly string[]]> = [
  ["../../../Views/citas.html", ["veh-color", "edit-color"]],
  ["../../../Views/admin.html", ["vehiculo-color"]],
];

/** Every `ARRAY[...]` string literal block found in the SQL (diagnostic + CHECK). */
const sqlArrays = (sql: string): string[][] =>
  Array.from(sql.matchAll(/ARRAY\[([\s\S]*?)\]/g), (m) =>
    Array.from(m[1].matchAll(/'([^']*)'/g), (x) => x[1])
  );

/** Non-empty option values of the `<select id="...">` in an HTML document. */
const selectValues = (html: string, id: string): string[] | null => {
  const m = html.match(new RegExp(`<select[^>]*id="${id}"[^>]*>([\\s\\S]*?)</select>`));
  if (!m) return null;
  return Array.from(m[1].matchAll(/<option value="([^"]*)"/g), (x) => x[1]).filter(
    (v) => v !== ""
  );
};

describe("color catalog: zod == SQL == frontend", () => {
  it("has no duplicate entries", () => {
    expect(new Set(COLORES_VEHICULO).size).toBe(COLORES_VEHICULO.length);
  });

  it("keeps the SQL migration arrays in sync with the catalog", () => {
    const arrays = sqlArrays(read(MIGRATION));
    expect(arrays.length).toBeGreaterThanOrEqual(1);
    for (const list of arrays) {
      expect(list).toEqual([...COLORES_VEHICULO]);
    }
  });

  for (const [page, ids] of PAGES) {
    it(`keeps the <select> options in sync with the catalog in ${page}`, () => {
      const html = read(page);
      for (const id of ids) {
        const values = selectValues(html, id);
        expect(values, `select #${id} not found in ${page}`).not.toBeNull();
        expect(values).toEqual([...COLORES_VEHICULO]);
      }
    });
  }
});
