import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  FORBIDDEN_IMPORT_PATTERNS,
  LAYER_PATHS,
  findForbiddenImports,
  scanLayers,
} from "./scan-dependencias";

const tempRoots: string[] = [];

function fixture(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "sdd-capas-"));
  tempRoots.push(root);
  for (const [relative, source] of Object.entries(files)) {
    const target = join(root, relative);
    mkdirSync(join(target, ".."), { recursive: true });
    writeFileSync(target, source, "utf8");
  }
  return root;
}

afterEach(() => {
  while (tempRoots.length > 0) {
    rmSync(tempRoots.pop() as string, { recursive: true, force: true });
  }
});

describe("layer dependency guard", () => {
  it("rejects @/Models/* imports in src/domain", () => {
    const root = fixture({
      "src/domain/cliente.ts": [
        'import { ClienteRepository } from "@/Models/ClienteRepository";',
        "",
        "export type Cliente = { id: string };",
        "",
      ].join("\n"),
    });

    const violations = scanLayers(root);

    expect(violations).toHaveLength(1);
    expect(violations[0]).toMatchObject({
      layer: "src/domain",
      pattern: "@/Models/*",
    });
  });

  it("rejects @/lib/* imports and process.env in src/application", () => {
    const root = fixture({
      "src/application/use-cases/listar.ts": [
        'import { db } from "@/lib/supabase";',
        "const url = process.env.SUPABASE_URL;",
        "export const listar = () => db.from(String(url));",
        "",
      ].join("\n"),
    });

    const violations = scanLayers(root);

    expect(violations.map((violation) => violation.pattern).sort()).toEqual([
      "@/lib/*",
      "process.env",
    ]);
  });

  it("accepts layer files with only allowed dependencies", () => {
    const root = fixture({
      "src/domain/ports/cliente.ts": [
        "export interface ClientePort { listar(): Promise<string[]> }",
        "",
      ].join("\n"),
      "src/application/use-cases/listar.ts": [
        'import type { ClientePort } from "@/domain/ports/cliente";',
        "export function listar(port: ClientePort) { return port.listar(); }",
        "",
      ].join("\n"),
    });

    expect(
      findForbiddenImports('import type { ClientePort } from "@/domain/ports/cliente";'),
    ).toEqual([]);
    expect(scanLayers(root)).toEqual([]);
  });

  it("scans the current repository layers", () => {
    expect(scanLayers(process.cwd())).toEqual([]);
  });
});

describe("layer configuration", () => {
  it("resolves five new aliases before @/lib/*", () => {
    const config = JSON.parse(
      readFileSync(join(process.cwd(), "tsconfig.json"), "utf8"),
    ) as { compilerOptions: { paths: Record<string, string[]> } };
    const paths = config.compilerOptions.paths;
    const keys = Object.keys(paths);
    const aliases: Array<[string, string]> = [
      ["@/domain/*", "./src/domain/*"],
      ["@/application/*", "./src/application/*"],
      ["@/infrastructure/*", "./src/infrastructure/*"],
      ["@/interfaces/*", "./src/interfaces/*"],
      ["@/config/*", "./src/config/*"],
    ];

    expect(keys.indexOf("@/lib/*")).toBeGreaterThan(-1);
    for (const [alias, target] of aliases) {
      expect(paths[alias]).toEqual([target]);
      expect(keys.indexOf(alias)).toBeLessThan(keys.indexOf("@/lib/*"));
    }
  });

  it("applies the same restricted patterns to both layers in ESLint", () => {
    const config = JSON.parse(
      readFileSync(join(process.cwd(), "config/eslintrc.json"), "utf8"),
    ) as {
      overrides?: Array<{
        files?: string[];
        rules?: Record<string, unknown>;
      }>;
    };
    const globs = LAYER_PATHS.map((layer) => `${layer}/**/*.ts`);
    const override = config.overrides?.find((entry) =>
      globs.every((glob) => entry.files?.includes(glob)),
    );

    expect(override?.rules?.["no-restricted-imports"]).toEqual([
      "error",
      { patterns: [...FORBIDDEN_IMPORT_PATTERNS] },
    ]);
  });
});
