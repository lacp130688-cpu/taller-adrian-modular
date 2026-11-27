import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
const fuente = readFileSync(resolve(process.cwd(), "modules/comentario/application/use-cases/comentario.service.ts"), "utf8");
describe("comentario port boundary", () => {
  it("types the service against the review port, without concrete repositories", () => {
    expect(fuente).toContain('from "@/comentario/domain/ports/comentario"');
    expect(fuente).not.toContain('from "@/lib/repositories"');
  });
});
