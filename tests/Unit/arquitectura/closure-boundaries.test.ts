import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { ErrorAplicacion } from "@/application/errors/error-aplicacion";
import * as controladores from "@/interfaces/http/controllers";
import * as middleware from "@/interfaces/http/middleware";
import { toApiError } from "@/interfaces/http/errors/mapper";
import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { created, noContent, ok } from "@/lib/utils/response";

const ROOT = join(process.cwd());

function leer(ruta: string): string {
  return readFileSync(join(ROOT, ruta), "utf8");
}

function rutasApi(): string[] {
  const encontradas: string[] = [];
  const visitar = (directorio: string) => {
    for (const entrada of readdirSync(directorio, { withFileTypes: true })) {
      const ruta = join(directorio, entrada.name);
      if (entrada.isDirectory()) {
        visitar(ruta);
      } else if (entrada.name === "route.ts") {
        encontradas.push(ruta);
      }
    }
  };
  visitar(join(ROOT, "src/app/api"));
  return encontradas;
}

describe("closure error boundary", () => {
  it("maps an application error to ApiError preserving every wire field", () => {
    const error = new ErrorAplicacion(
      "Posible cliente duplicado",
      409,
      "POSIBLE_DUPLICADO",
      ["Un cliente existente coincide"],
      { posibles_duplicados: [{ id: 1 }] }
    );

    const mapeado = toApiError(error);

    expect(mapeado.statusCode).toBe(409);
    expect(mapeado.code).toBe("POSIBLE_DUPLICADO");
    expect(mapeado.message).toBe("Posible cliente duplicado");
    expect(mapeado.details).toEqual(["Un cliente existente coincide"]);
    expect(mapeado.toJSON()).toEqual({
      success: false,
      error: {
        code: "POSIBLE_DUPLICADO",
        message: "Posible cliente duplicado",
        details: ["Un cliente existente coincide"],
        datos: { posibles_duplicados: [{ id: 1 }] },
      },
    });
  });

  it("omits `datos` when the application error carries no payload", () => {
    const mapeado = toApiError(new ErrorAplicacion("Sin permisos", 403, "FORBIDDEN"));

    expect(mapeado.toJSON()).toEqual({
      success: false,
      error: { code: "FORBIDDEN", message: "Sin permisos", details: [] },
    });
  });

  it("exposes the canonical HTTP primitives through thin facades", () => {
    expect(controladores.ok).toBe(ok);
    expect(controladores.created).toBe(created);
    expect(controladores.noContent).toBe(noContent);
    expect(controladores.handleApiError).toBe(handleApiError);
    expect(middleware.getUser).toBe(getUser);
    expect(middleware.requireAdmin).toBe(requireAdmin);
  });
});

describe("closure artifacts", () => {
  it("keeps the 50 route adapters in place", () => {
    expect(rutasApi()).toHaveLength(50);
  });

  it("declares ADR 002 as superseding ADR 001 while preserving what remains valid", () => {
    const adr = leer("openspec/decisions/002-modular-monolith.md");

    expect(adr).toMatch(/supera a ADR 001/i);
    expect(adr).toContain("001-use-mvc.md");
    expect(adr).toContain("src/domain");
    expect(adr).toMatch(/estrategia B/i);
    expect(adr).toMatch(/vigencia/i);
  });

  it("updates both guides to describe the layered monolith", () => {
    for (const ruta of ["config/README.md", "openspec/specs/README.md"]) {
      const texto = leer(ruta);
      expect(texto).toContain("src/domain");
      expect(texto).toContain("src/application");
      expect(texto).toContain("002-modular-monolith.md");
      expect(texto).not.toContain("**Decisión: las capas MVC son la estructura de primer nivel en `app/`; `src/` es solo el adaptador del framework Next.js.**");
    }
  });
});
