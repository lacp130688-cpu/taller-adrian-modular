import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const FORBIDDEN_IMPORT_PATTERNS = [
  "next",
  "next/*",
  "@supabase/*",
  "@/lib/*",
  "@/Models/*",
  "@/Services/*",
  "@/Controllers/*",
  "@/Core/*",
  "@/Helpers/*",
  "node:*",
  "cloudflare",
  "@/infrastructure/*",
  "@/auth/infrastructure/*",
  "@/cliente/infrastructure/*",
  "@/vehiculo/infrastructure/*",
  "@/cita/infrastructure/*",
  "@/horario-bloqueado/infrastructure/*",
  "@/inventario/infrastructure/*",
  "@/servicio/infrastructure/*",
  "@/comentario/infrastructure/*",
] as const;

export const LAYER_PATHS = ["domain", "application"] as const;

const MODULE_LAYER_PATHS = [
  "modules/auth/domain",
  "modules/auth/application",
  "modules/cliente/domain",
  "modules/cliente/application",
  "modules/vehiculo/domain",
  "modules/vehiculo/application",
  "modules/cita/domain",
  "modules/cita/application",
  "modules/horario-bloqueado/domain",
  "modules/horario-bloqueado/application",
  "modules/inventario/domain",
  "modules/inventario/application",
  "modules/servicio/domain",
  "modules/servicio/application",
  "modules/comentario/domain",
  "modules/comentario/application",
] as const;

const DEFAULT_LAYER_PATHS = [...LAYER_PATHS, ...MODULE_LAYER_PATHS] as const;

export type LayerViolation = {
  file: string;
  layer: string;
  pattern: string;
};

const IMPORT_SPECIFIER = /(?:from\s*|import\s*|require\s*\(\s*)["']([^"']+)["']/g;

function matchesPattern(specifier: string, pattern: string): boolean {
  return pattern.endsWith("*")
    ? specifier.startsWith(pattern.slice(0, -1))
    : specifier === pattern;
}

export function findForbiddenImports(source: string): string[] {
  const found = new Set<string>();

  for (const match of Array.from(source.matchAll(IMPORT_SPECIFIER))) {
    for (const pattern of FORBIDDEN_IMPORT_PATTERNS) {
      if (matchesPattern(match[1], pattern)) {
        found.add(pattern);
      }
    }
  }

  return Array.from(found);
}

function findPatterns(source: string): string[] {
  const patterns = findForbiddenImports(source);
  return /\bprocess\s*\.\s*env\b/.test(source) ? [...patterns, "process.env"] : patterns;
}

function listTypeScriptFiles(directory: string): string[] {
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return [];
  }

  const files: string[] = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...listTypeScriptFiles(path));
    } else if (entry.name.endsWith(".ts")) {
      files.push(path);
    }
  }
  return files;
}

export function scanLayers(
  root: string,
  layers: readonly string[] = DEFAULT_LAYER_PATHS,
): LayerViolation[] {
  const violations: LayerViolation[] = [];

  for (const layer of layers) {
    for (const file of listTypeScriptFiles(join(root, layer))) {
      const source = readFileSync(file, "utf8");
      for (const pattern of findPatterns(source)) {
        violations.push({ file: file.replace(/\\/g, "/"), layer, pattern });
      }
    }
  }

  return violations;
}
