import { describe, expect, it } from "vitest";

import {
  canonizarMarcaVehiculo,
  MARCAS_VEHICULO,
  NOMBRE_PERSONA_REGEX,
  PLACA_MAX,
  PLACA_REGEX,
  TELEFONO_REGEX,
} from "@/lib/validations/reglas";

describe("TELEFONO_REGEX", () => {
  it("accepts an 8-digit number starting with 5, 6 or 7", () => {
    expect(TELEFONO_REGEX.test("51234567")).toBe(true);
    expect(TELEFONO_REGEX.test("61234567")).toBe(true);
    expect(TELEFONO_REGEX.test("71234567")).toBe(true);
  });

  it("rejects a leading digit other than 5, 6 or 7", () => {
    expect(TELEFONO_REGEX.test("41234567")).toBe(false);
    expect(TELEFONO_REGEX.test("81234567")).toBe(false);
    expect(TELEFONO_REGEX.test("01234567")).toBe(false);
    expect(TELEFONO_REGEX.test("91234567")).toBe(false);
  });

  it("rejects any length other than 8 digits", () => {
    expect(TELEFONO_REGEX.test("7123456")).toBe(false);
    expect(TELEFONO_REGEX.test("712345678")).toBe(false);
  });

  it("rejects spaces, dashes, country codes and letters", () => {
    expect(TELEFONO_REGEX.test("762 68556")).toBe(false);
    expect(TELEFONO_REGEX.test("762-68556")).toBe(false);
    expect(TELEFONO_REGEX.test("+59176268556")).toBe(false);
    expect(TELEFONO_REGEX.test("7626855a")).toBe(false);
  });
});

describe("PLACA_REGEX", () => {
  // The rule is the Bolivian plate as the workshop writes it: up to four
  // digits glued to three letters (5318ERI). There is no dash: every placa in
  // production is stored without one.
  it("accepts up to 4 digits followed by 3 letters", () => {
    expect(PLACA_REGEX.test("1234ABC")).toBe(true);
    expect(PLACA_REGEX.test("123ABC")).toBe(true);
    expect(PLACA_REGEX.test("12ABC")).toBe(true);
    expect(PLACA_REGEX.test("1ABC")).toBe(true);
  });

  it("accepts lower case letters (the schema upper-cases them later)", () => {
    expect(PLACA_REGEX.test("1234abc")).toBe(true);
  });

  it("rejects more than 4 digits", () => {
    expect(PLACA_REGEX.test("12345ABC")).toBe(false);
  });

  it("rejects a dash or the old free-text format", () => {
    expect(PLACA_REGEX.test("1234-ABC")).toBe(false);
    expect(PLACA_REGEX.test("ABC123")).toBe(false);
    expect(PLACA_REGEX.test("URL-6458")).toBe(false);
  });

  it("rejects a letter count other than 3", () => {
    expect(PLACA_REGEX.test("1234AB")).toBe(false);
    expect(PLACA_REGEX.test("1234ABCD")).toBe(false);
  });

  it("rejects spaces and other separators", () => {
    expect(PLACA_REGEX.test("1234 ABC")).toBe(false);
    expect(PLACA_REGEX.test("1234_ABC")).toBe(false);
  });

  it("fits in the declared maximum length", () => {
    expect(PLACA_MAX).toBe(8);
    // The longest plate the rule accepts is 7 characters; the constant keeps a
    // little room for the browser input, so it must not be smaller.
    expect("1234ABC".length).toBeLessThanOrEqual(PLACA_MAX);
  });
});

describe("NOMBRE_PERSONA_REGEX", () => {
  it("accepts a name with a surname", () => {
    expect(NOMBRE_PERSONA_REGEX.test("Luis Antonio")).toBe(true);
    expect(NOMBRE_PERSONA_REGEX.test("Juan Perez")).toBe(true);
    expect(NOMBRE_PERSONA_REGEX.test("José María")).toBe(true);
  });

  it("accepts the separators real names need", () => {
    expect(NOMBRE_PERSONA_REGEX.test("O'Brien Smith")).toBe(true);
    expect(NOMBRE_PERSONA_REGEX.test("Jean-Pierre Dubois")).toBe(true);
    expect(NOMBRE_PERSONA_REGEX.test("Maria de la Cruz")).toBe(true);
    expect(NOMBRE_PERSONA_REGEX.test("St. Clair Smith")).toBe(true);
  });

  it("accepts several spaces between the words", () => {
    expect(NOMBRE_PERSONA_REGEX.test("Luis   Antonio")).toBe(true);
  });

  it("rejects a single word", () => {
    expect(NOMBRE_PERSONA_REGEX.test("Juan")).toBe(false);
    expect(NOMBRE_PERSONA_REGEX.test("Ana")).toBe(false);
    expect(NOMBRE_PERSONA_REGEX.test("Ñusta")).toBe(false);
  });

  it("rejects keyboard noise and digits", () => {
    expect(NOMBRE_PERSONA_REGEX.test("jhkhpojojoj")).toBe(false);
    expect(NOMBRE_PERSONA_REGEX.test("123")).toBe(false);
    expect(NOMBRE_PERSONA_REGEX.test("Juan2")).toBe(false);
    expect(NOMBRE_PERSONA_REGEX.test("Juan Perez 2")).toBe(false);
  });

  it("rejects symbols and markup", () => {
    expect(NOMBRE_PERSONA_REGEX.test("Juan@perez")).toBe(false);
    expect(NOMBRE_PERSONA_REGEX.test("Juan#Perez")).toBe(false);
    expect(NOMBRE_PERSONA_REGEX.test("<script>")).toBe(false);
    expect(NOMBRE_PERSONA_REGEX.test("Juan_Perez")).toBe(false);
    expect(NOMBRE_PERSONA_REGEX.test("Juan/Perez")).toBe(false);
  });

  it("rejects a leading separator or an empty string", () => {
    expect(NOMBRE_PERSONA_REGEX.test("-Perez Perez")).toBe(false);
    expect(NOMBRE_PERSONA_REGEX.test("")).toBe(false);
  });

  it("rejects emoji", () => {
    expect(NOMBRE_PERSONA_REGEX.test("Juan 😀 Perez")).toBe(false);
  });

  it("accepts a name with surrounding spaces once trimmed", () => {
    // The schema trims BEFORE the regex runs, so the value the rule sees is
    // the trimmed one. The test asserts that value, not the raw string.
    expect(NOMBRE_PERSONA_REGEX.test(" Perez Luis ".trim())).toBe(true);
  });
});

describe("canonizarMarcaVehiculo", () => {
  it("folds a known make typed in lower case onto its canonical spelling", () => {
    expect(canonizarMarcaVehiculo("suzuki")).toBe("Suzuki");
    expect(canonizarMarcaVehiculo("chrysler")).toBe("Chrysler");
  });

  it("is case-insensitive and ignores surrounding whitespace", () => {
    expect(canonizarMarcaVehiculo("  TOYOTA  ")).toBe("Toyota");
    expect(canonizarMarcaVehiculo("land rover")).toBe("Land Rover");
    expect(canonizarMarcaVehiculo("LAND ROVER")).toBe("Land Rover");
  });

  it("ignores invisible characters that travel with pasted text", () => {
    expect(canonizarMarcaVehiculo("Suzuki\u00a0")).toBe("Suzuki");
    expect(canonizarMarcaVehiculo("\tNissan ")).toBe("Nissan");
  });

  it("leaves an unknown make exactly as the owner wrote it (trimmed)", () => {
    expect(canonizarMarcaVehiculo("  Zeekr ")).toBe("Zeekr");
    expect(canonizarMarcaVehiculo("mi marca")).toBe("mi marca");
  });

  it("keeps every catalog entry stable under its own canonicalisation", () => {
    for (const marca of MARCAS_VEHICULO) {
      expect(canonizarMarcaVehiculo(marca)).toBe(marca);
    }
  });

  it("does not contain accents that would break the SQL comparison", () => {
    // `Citroën` is the only catalog entry with a non-ASCII letter; it is kept
    // because it is the real brand spelling. This test documents the intent so
    // a future entry does not silently add a mangled character.
    const noAscii = MARCAS_VEHICULO.filter((m) => !/^[\x20-\x7e]+$/.test(m));
    expect(noAscii).toEqual(["Citroën"]);
  });
});
