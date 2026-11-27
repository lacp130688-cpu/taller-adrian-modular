import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  APELLIDOS_PERSONA_MENSAJE,
  APELLIDOS_PERSONA_REGEX,
  MODELO_VEHICULO_MENSAJE,
  MODELO_VEHICULO_REGEX,
  NOMBRES_PERSONA_MENSAJE,
  NOMBRES_PERSONA_REGEX,
  PLACA_MENSAJE,
  PLACA_REGEX,
  REPUESTO_NOMBRE_MENSAJE,
  REPUESTO_NOMBRE_REGEX,
  TELEFONO_MENSAJE,
  TELEFONO_REGEX,
} from "@/lib/validations/reglas";

// The browser file is an IIFE that publishes its rules on the global object.
// Loading it lets this test compare the real RegExp instances - including the
// ones built with `new RegExp(...)` - rather than a source parser that only
// understands `var X = /.../`.
import "../../../Views/js/reglas.js";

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
 * THE NAME RULE (ATOMIC FIELDS)
 * A name identifies a person: `nombres` (1-3 words) and `apellidos` (1-2
 * words), each word 3-12 letters. Those rules live in `NOMBRES_PERSONA_REGEX`
 * and `APELLIDOS_PERSONA_REGEX`; the server, the browser guard and the HTML
 * `pattern` copies have to accept and reject exactly the same values.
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

type ReglasNavegador = Record<string, RegExp | string>;
const ReglasDelNavegador = (globalThis as typeof globalThis & {
  ReglasTaller: ReglasNavegador;
}).ReglasTaller;

/** A browser RegExp, whether declared as a literal or with `new RegExp(...)`. */
const regexDelNavegador = (nombre: string): RegExp => {
  const valor = ReglasDelNavegador[nombre];

  if (!(valor instanceof RegExp)) {
    throw new Error(`Views/js/reglas.js must expose ${nombre} as a RegExp`);
  }

  return valor;
};

/** A browser validation message. */
const mensajeDelNavegador = (nombre: string): string => {
  const valor = ReglasDelNavegador[nombre];

  if (typeof valor !== "string") {
    throw new Error(`Views/js/reglas.js must expose ${nombre} as a string`);
  }

  return valor;
};

/**
 * `\d` and `[0-9]` are the same rule written two ways, and `\u00c0` is how the
 * browser spells the character the backend writes literally. The comparison
 * normalises notation, not meaning: two copies that reject different inputs
 * still fail.
 */
const normalizar = (source: string): string =>
  source
    .replace(/\\d/g, "[0-9]")
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hexadecimal: string) =>
      String.fromCharCode(parseInt(hexadecimal, 16))
    )
    // The browser copy of the repuesto rule enumerates the accented vowels;
    // the server writes the same class as a range. Collapse that one spelling
    // difference so any OTHER drift still fails the comparison.
    .replace(/\[aeiouAEIOUàáèéìíòóùú\]/g, "[aeiouAEIOUÀ-ÿ]");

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
    // The normalized name rule is two atomic fields. Comparing the legacy
    // full-name alias would pin a rule no API gate applies any more.
    nombre: "nombres",
    frontend: "NOMBRES_REGEX",
    frontendMensaje: "NOMBRES_MENSAJE",
    servidor: NOMBRES_PERSONA_REGEX.source,
    mensaje: NOMBRES_PERSONA_MENSAJE,
  },
  {
    nombre: "apellidos",
    frontend: "APELLIDOS_REGEX",
    frontendMensaje: "APELLIDOS_MENSAJE",
    servidor: APELLIDOS_PERSONA_REGEX.source,
    mensaje: APELLIDOS_PERSONA_MENSAJE,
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
        () => regexDelNavegador(regla.frontend),
        `Views/js/reglas.js must declare ${regla.frontend}`
      ).not.toThrow();
    }
  });

  it("uses the same regex on both sides", () => {
    for (const regla of REGLAS) {
      expect(
        normalizar(regexDelNavegador(regla.frontend).source),
        `the ${regla.nombre} regex drifted between the server and the browser`
      ).toBe(normalizar(regla.servidor));
    }
  });

  it("shows the same message on both sides", () => {
    for (const regla of REGLAS) {
      expect(
        mensajeDelNavegador(regla.frontendMensaje),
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
    // The gate that runs is the atomic `nombres` rule: compare its two copies
    // with the same inputs instead of the legacy full-name alias.
    const delFrontend = regexDelNavegador("NOMBRES_REGEX");

    for (const nombre of [
      "Luis Antonio",
      "María de la Cruz",
      "Ñusta Marina",
      "Luis   Antonio",
    ]) {
      expect(NOMBRES_PERSONA_REGEX.test(nombre), `${nombre} should be accepted`).toBe(true);
      expect(delFrontend.test(nombre), `${nombre} should be accepted`).toBe(true);
    }

    for (const nombre of ["Jo", "jhkhpojojoj1", "123", "Ana@", "", "O'Brien Smith", "Jean-Pierre Dubois"]) {
      expect(NOMBRES_PERSONA_REGEX.test(nombre), `${nombre} should be rejected`).toBe(false);
      expect(delFrontend.test(nombre), `${nombre} should be rejected`).toBe(false);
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
  // The legacy full-name alias is deliberately absent: no form uses it as a
  // gate any more. The active fallbacks are the atomic name fields below.
  const SERVIDOR_POR_NOMBRE: Record<string, string> = {
    TELEFONO_REGEX: TELEFONO_REGEX.source,
    PLACA_REGEX: PLACA_REGEX.source,
    NOMBRES_REGEX: NOMBRES_PERSONA_REGEX.source,
    APELLIDOS_REGEX: APELLIDOS_PERSONA_REGEX.source,
    MODELO_VEHICULO_REGEX: MODELO_VEHICULO_REGEX.source,
  };

  it("every inline fallback matches the server rule", () => {
    const archivos = jsRecursivos(path("../../../Views/js/"));
    let encontrados = 0;

    expect(archivos.length).toBeGreaterThan(0);

    for (const ruta of archivos) {
      const fuente = readFileSync(ruta, "utf8");
      const fallback = /Reglas(?:Taller)?\.([A-Z0-9_]+)\s*:\s*\/((?:\\.|[^/\n])+?)\//g;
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

  it("gives every customer name input its atomic name pattern", () => {
    const campos = [
      {
        etiqueta: "nombres",
        selector: /(?:id|name)="(?:nombres|cliente-nombres)"/,
        servidor: NOMBRES_PERSONA_REGEX,
      },
      {
        etiqueta: "apellidos",
        selector: /(?:id|name)="(?:apellidos|cliente-apellidos)"/,
        servidor: APELLIDOS_PERSONA_REGEX,
      },
    ];

    for (const { etiqueta, selector, servidor } of campos) {
      const esperado = `pattern="${sinAnclas(normalizar(servidor.source))}"`;
      let encontrados = 0;

      for (const { archivo, html } of htmls) {
        const inputs = Array.from(html.matchAll(/<input[^>]*>/g), (m) => m[0])
          .filter((tag) => selector.test(tag));

        for (const tag of inputs) {
          encontrados += 1;

          expect(
            normalizar(tag),
            `${archivo} has a ${etiqueta} input without the ${etiqueta} pattern`
          ).toContain(esperado);

          // One valid word is at least three letters ("Ana"). A shorter
          // `minlength` would let the browser accept what the server rejects.
          const minlength = tag.match(/minlength="(\d+)"/);
          if (minlength) {
            expect(
              Number(minlength[1]),
              `${archivo} has a ${etiqueta} input whose minlength contradicts the name rule`
            ).toBeGreaterThanOrEqual(3);
          }
        }
      }

      expect(
        encontrados,
        `no ${etiqueta} input was found in the frontend pages`
      ).toBeGreaterThan(0);
    }
  });
});
