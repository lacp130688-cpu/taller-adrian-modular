import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  MODELO_VEHICULO_MENSAJE,
  MODELO_VEHICULO_REGEX,
  NOMBRE_PERSONA_MENSAJE,
  NOMBRE_PERSONA_REGEX,
  PLACA_MENSAJE,
  PLACA_REGEX,
  REPUESTO_NOMBRE_MENSAJE,
  REPUESTO_NOMBRE_REGEX,
  TELEFONO_MENSAJE,
  TELEFONO_REGEX,
} from "@/lib/validations/reglas";

/**
 * The workshop's rules are written in THREE places, and they must agree:
 *
 *   1. `backend/lib/validations/reglas.ts`  - the server, the only authority.
 *   2. `Views/js/reglas.js`               - the browser guard.
 *   3. the HTML `pattern` attributes         - the browser's own validation.
 *
 * WHY THIS TEST EXISTS
 * Duplicated rules drift. It already happened: the public registration
 * endpoint kept a weaker name rule than the admin panel, because the rule
 * had been copied instead of shared, and a customer could be created with a
 * name the workshop could never search for.
 *
 * A duplicated rule is only dangerous while nobody compares the copies. This
 * test IS that comparison, and it fails the moment a copy is edited without
 * the others.
 *
 * THE NAME RULE (TWO WORDS)
 * A name identifies a person: it needs a name AND a surname. The rule lives
 * in `NOMBRE_PERSONA_REGEX` and the three copies of it (server, browser
 * guard, HTML `pattern`) have to accept and reject exactly the same names.
 *
 * WHY THE HTML IS INCLUDED
 * The `pattern` attribute is not decoration: it is what the browser uses to
 * block the form before the request is even sent. A `pattern` that disagrees
 * with the server produces a form that ACCEPTS what the server will then
 * REJECT - the worst kind of bug, because the user only finds out after
 * filling the whole form in.
 *
 * WHAT IS DELIBERATELY NOT HERE
 * The `marca` catalog: it has an escape hatch ("Otra marca..."), so it is a
 * suggestion, not a closed vocabulary. `marca-catalog.test.ts` covers it.
 */

const path = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const read = (rel: string) => readFileSync(path(rel), "utf8");

const FRONTEND_REGLAS = read("../../../Views/js/reglas.js");
const FRONTEND_DIR = path("../../../Views/");

/**
 * `\d` and `[0-9]` are the same rule written two ways. The backend uses `\d`
 * and the browser files spell it out, so the comparison normalises one into
 * the other instead of demanding a cosmetic change on both sides.
 */
const normalizar = (source: string): string => source.replace(/\\d/g, "[0-9]");

/** An HTML `pattern` is implicitly anchored, so the anchors are dropped. */
const sinAnclas = (source: string): string =>
  source.replace(/^\^/, "").replace(/\$$/, "");

/** The `source` of a regex literal assigned to `var <nombre> = /.../`. */
const regexEn = (fuente: string, nombre: string): string | null => {
  const m = fuente.match(
    new RegExp("var\\s+" + nombre + "\\s*=\\s*/((?:\\\\.|[^/\\n])+?)/")
  );
  return m ? m[1] : null;
};

/** The value of a string constant assigned to `var <nombre> = '...'` or `"..."`. */
const textoEn = (fuente: string, nombre: string): string | null => {
  const m = fuente.match(
    new RegExp(
      "var\\s+" + nombre + "\\s*=\\s*(['\"])((?:\\\\.|(?!\\1)[^\\n])*)\\1"
    )
  );
  return m ? m[2] : null;
};

/**
 * Every rule, as the server knows it, next to the name the frontend uses for
 * the same thing.
 */
const REGLAS = [
  {
    nombre: "telefono",
    frontend: "TELEFONO_REGEX",
    frontendMensaje: "TELEFONO_MENSAJE",
    servidor: TELEFONO_REGEX.source,
    mensaje: TELEFONO_MENSAJE,
  },
  {
    nombre: "placa",
    frontend: "PLACA_REGEX",
    frontendMensaje: "PLACA_MENSAJE",
    servidor: PLACA_REGEX.source,
    mensaje: PLACA_MENSAJE,
  },
  {
    nombre: "nombre",
    frontend: "NOMBRE_REGEX",
    frontendMensaje: "NOMBRE_MENSAJE",
    servidor: NOMBRE_PERSONA_REGEX.source,
    mensaje: NOMBRE_PERSONA_MENSAJE,
  },
  {
    // Un repuesto NO es una persona: la regla es otra (empieza con letra,
    // 3+ caracteres, admite numeros y medidas) y comparte el mismo mecanismo
    // de comparacion, porque el `pattern` del modal de repuestos es lo que
    // bloquea el formulario antes de que el servidor lo vea.
    nombre: "repuesto",
    frontend: "REPUESTO_NOMBRE_REGEX",
    frontendMensaje: "REPUESTO_NOMBRE_MENSAJE",
    servidor: REPUESTO_NOMBRE_REGEX.source,
    mensaje: REPUESTO_NOMBRE_MENSAJE,
  },
  {
    nombre: "modelo",
    frontend: "MODELO_VEHICULO_REGEX",
    frontendMensaje: "MODELO_VEHICULO_MENSAJE",
    servidor: MODELO_VEHICULO_REGEX.source,
    mensaje: MODELO_VEHICULO_MENSAJE,
  },
] as const;

describe("rules: backend == Views/js/reglas.js", () => {
  it("declares every rule the server declares", () => {
    for (const regla of REGLAS) {
      expect(
        regexEn(FRONTEND_REGLAS, regla.frontend),
        `Views/js/reglas.js must declare ${regla.frontend}`
      ).not.toBeNull();
    }
  });

  it("uses the same regex on both sides", () => {
    for (const regla of REGLAS) {
      const delFrontend = regexEn(FRONTEND_REGLAS, regla.frontend);

      expect(
        normalizar(delFrontend ?? ""),
        `the ${regla.nombre} regex drifted between the server and the browser`
      ).toBe(normalizar(regla.servidor));
    }
  });

  it("shows the same message on both sides", () => {
    for (const regla of REGLAS) {
      const delFrontend = textoEn(FRONTEND_REGLAS, regla.frontendMensaje);

      expect(
        delFrontend,
        `Views/js/reglas.js must declare ${regla.frontendMensaje}`
      ).toBe(regla.mensaje);
    }
  });

  it("rejects the same phones on both sides", () => {
    const delFrontend = new RegExp(
      `^(?:${regexEn(FRONTEND_REGLAS, "TELEFONO_REGEX")})$`
    );

    for (const telefono of ["71234567", "61234567", "51234567"]) {
      expect(TELEFONO_REGEX.test(telefono)).toBe(true);
      expect(delFrontend.test(telefono)).toBe(true);
    }

    for (const telefono of ["1234567", "91234567", "41234567", "7123456", "712345678"]) {
      expect(TELEFONO_REGEX.test(telefono)).toBe(false);
      expect(delFrontend.test(telefono)).toBe(false);
    }
  });

  it("accepts and rejects the same names on both sides", () => {
    const delFrontend = new RegExp(
      `^(?:${regexEn(FRONTEND_REGLAS, "NOMBRE_REGEX")})$`
    );

    for (const nombre of [
      "Luis Antonio",
      "Maria de la Cruz",
      "O'Brien Smith",
      "Jean-Pierre Dubois",
      "Luis   Antonio",
    ]) {
      expect(NOMBRE_PERSONA_REGEX.test(nombre)).toBe(true);
      expect(delFrontend.test(nombre)).toBe(true);
    }

    for (const nombre of ["Juan", "jhkhpojojoj", "123", "Ana", ""]) {
      expect(NOMBRE_PERSONA_REGEX.test(nombre)).toBe(false);
      expect(delFrontend.test(nombre)).toBe(false);
    }
  });

  it("accepts and rejects the same repuesto names on both sides", () => {
    const delFrontend = new RegExp(
      `^(?:${regexEn(FRONTEND_REGLAS, "REPUESTO_NOMBRE_REGEX")})$`
    );

    for (const nombre of [
      "Filtro de aceite",
      "Aceite 20W-50 (1 L)",
      "Manguera 5/16",
      "Codo 90°",
      "Bujía NGK BKR6E",
      "O'Ring",
      "N.° 4",
    ]) {
      expect(REPUESTO_NOMBRE_REGEX.test(nombre)).toBe(true);
      expect(delFrontend.test(nombre)).toBe(true);
    }

    // Ruido de teclado, un codigo pelado y un nombre de una sola letra: el
    // servidor y el formulario tienen que rechazarlos igual.
    for (const nombre of ["", "ab", "12345", "@@@@", "  Filtro", "///"]) {
      expect(REPUESTO_NOMBRE_REGEX.test(nombre)).toBe(false);
      expect(delFrontend.test(nombre)).toBe(false);
    }
  });
});

/**
 * The rules are ALSO copied as inline fallbacks inside the browser scripts:
 *
 *     var NOMBRE_PERSONA_RE = Reglas ? Reglas.NOMBRE_REGEX : /^...$/;
 *
 * The fallback only runs when `js/reglas.js` did not load, which is exactly
 * when a stale copy is most dangerous: it silently ACCEPTS what the server
 * will then REJECT, and the user finds out after filling the whole form.
 * A copy nobody compares is a copy that drifts, so this compares them all.
 */
function jsRecursivos(dir: string): string[] {
  const salida: string[] = [];

  for (const entrada of readdirSync(dir, { withFileTypes: true })) {
    const ruta = dir + entrada.name;

    if (entrada.isDirectory()) {
      salida.push(...jsRecursivos(ruta + "/"));
    } else if (entrada.name.endsWith(".js")) {
      salida.push(ruta);
    }
  }

  return salida;
}

describe("rules: the inline browser FALLBACKS agree too", () => {
  const SERVIDOR_POR_NOMBRE: Record<string, string> = {
    TELEFONO_REGEX: TELEFONO_REGEX.source,
    PLACA_REGEX: PLACA_REGEX.source,
    NOMBRE_REGEX: NOMBRE_PERSONA_REGEX.source,
  };

  it("every `Reglas.X : /.../` fallback matches the server rule", () => {
    const archivos = jsRecursivos(path("../../../Views/js/"));
    let encontrados = 0;

    expect(archivos.length).toBeGreaterThan(0);

    for (const ruta of archivos) {
      const fuente = readFileSync(ruta, "utf8");
      const fallback = /Reglas\.([A-Z0-9_]+)\s*:\s*\/((?:\\.|[^/\n])+?)\//g;
      let coincidencia: RegExpExecArray | null;

      while ((coincidencia = fallback.exec(fuente)) !== null) {
        const propiedad = coincidencia[1];
        const literal = coincidencia[2];
        const esperado = SERVIDOR_POR_NOMBRE[propiedad];

        if (esperado === undefined) {
          continue;
        }

        encontrados += 1;

        expect(
          normalizar(literal),
          `${ruta}: the ${propiedad} fallback drifted from the server rule`
        ).toBe(normalizar(esperado));
      }
    }

    // A vacuous pass would hide a scan that no longer finds anything.
    expect(encontrados).toBeGreaterThan(0);
  });
});

describe("rules: the HTML pattern attributes agree too", () => {
  const htmls = readdirSync(FRONTEND_DIR)
    .filter((f) => f.endsWith(".html"))
    .map((f) => ({ archivo: f, html: readFileSync(FRONTEND_DIR + f, "utf8") }));

  it("found the frontend pages to check", () => {
    expect(htmls.length).toBeGreaterThan(0);
  });

  it("only uses patterns that are one of the workshop rules", () => {
    const conocidos = REGLAS.map((r) => normalizar(sinAnclas(r.servidor)));

    for (const { archivo, html } of htmls) {
      const patterns = Array.from(
        html.matchAll(/pattern="([^"]*)"/g),
        (m) => m[1]
      );

      for (const pattern of patterns) {
        expect(
          conocidos,
          `${archivo} uses the pattern "${pattern}", which is not one of the workshop's rules`
        ).toContain(normalizar(sinAnclas(pattern)));
      }
    }
  });

  it("only uses patterns the browser can compile with the v flag", () => {
    // El navegador compila `pattern` con el flag `v`. Si el patron no compila,
    // lo DESCARTA EN SILENCIO y el campo queda sin validar: el formulario
    // acepta cualquier cosa y no hay error visible. Un `(` sin escapar dentro
    // de una clase alcanza para romperlo.
    for (const { archivo, html } of htmls) {
      const patterns = Array.from(
        html.matchAll(/pattern="([^"]*)"/g),
        (m) => m[1]
      );

      for (const pattern of patterns) {
        expect(
          () => new RegExp(pattern, "v"),
          `${archivo}: the pattern "${pattern}" does not compile with the browser's v flag`
        ).not.toThrow();
      }
    }
  });

  it("limits every phone input to 8 characters", () => {
    for (const { archivo, html } of htmls) {
      const telefonos = Array.from(
        html.matchAll(/<input[^>]*type="tel"[^>]*>/g),
        (m) => m[0]
      );

      for (const tag of telefonos) {
        expect(
          tag,
          `${archivo} has a phone input without maxlength="8"`
        ).toContain('maxlength="8"');
        expect(
          tag,
          `${archivo} has a phone input without the phone pattern`
        ).toContain(`pattern="${sinAnclas(normalizar(TELEFONO_REGEX.source))}"`);
      }
    }
  });

  it("gives every customer name input the name pattern", () => {
    const esperado = `pattern="${sinAnclas(normalizar(NOMBRE_PERSONA_REGEX.source))}"`;
    let encontrados = 0;

    for (const { archivo, html } of htmls) {
      const nombres = Array.from(
        html.matchAll(
          /<input[^>]*(?:id="(?:nombre|cliente-nombre)"|name="nombre")[^>]*>/g
        ),
        (m) => m[0]
      );

      for (const tag of nombres) {
        encontrados += 1;

        expect(
          tag,
          `${archivo} has a customer name input without the name pattern`
        ).toContain(esperado);

        // Two words need at least five characters ("Ana Li"). A shorter
        // `minlength` would let the browser accept a name the server rejects.
        const minlength = tag.match(/minlength="(\d+)"/);
        if (minlength) {
          expect(
            Number(minlength[1]),
            `${archivo} has a customer name input whose minlength contradicts the two-word rule`
          ).toBeGreaterThanOrEqual(5);
        }
      }
    }

    expect(
      encontrados,
      "no customer name input was found in the frontend pages"
    ).toBeGreaterThan(0);
  });
});
