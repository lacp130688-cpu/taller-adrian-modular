import { describe, expect, it } from "vitest";

/**
 * Unit tests for the duplicate-detection rules.
 *
 * These functions are PURE, so they are tested without any database: what is
 * pinned here is the meaning of "the same customer" - the e-mail local part,
 * the phone, and the name similarity - which is the part that decides whether
 * a customer is turned away.
 */
import {
  extraerLocalParte,
  normalizarNombre,
  senalesDuplicado,
  similitudDice,
  tokensNombre,
  trigramas,
  SIMILITUD_NOMBRE_MIN,
} from "@/lib/validations/duplicados";

describe("normalizarNombre", () => {
  it("lower-cases the name", () => {
    expect(normalizarNombre("LUIS ANTONIO")).toBe("luis antonio");
  });

  it("removes the accents, so the same name written two ways matches", () => {
    expect(normalizarNombre("José Pérez")).toBe("jose perez");
    expect(normalizarNombre("Jose Perez")).toBe("jose perez");
    expect(normalizarNombre("José Pérez")).toBe(normalizarNombre("Jose Perez"));
  });

  it("removes the tilde of the Ñ, which is a letter and not an accent mark", () => {
    expect(normalizarNombre("Ñusta Marina")).toBe("nusta marina");
  });

  it("collapses the repeated spaces and trims the ends", () => {
    expect(normalizarNombre("  Luis   Antonio  ")).toBe("luis antonio");
  });

  it("returns an empty string for an empty name", () => {
    expect(normalizarNombre("")).toBe("");
    expect(normalizarNombre("   ")).toBe("");
  });
});

describe("tokensNombre", () => {
  it("splits the name into lower-cased words", () => {
    expect(tokensNombre("Luis Antonio Cocaure")).toEqual(["luis", "antonio", "cocaure"]);
  });

  it("drops the words of a single character", () => {
    expect(tokensNombre("Ana B Perez")).toEqual(["ana", "perez"]);
  });

  it("does not repeat a word", () => {
    expect(tokensNombre("Ana Ana Perez")).toEqual(["ana", "perez"]);
  });

  it("keeps the accents, so the repository can search both forms", () => {
    // The token travels WITH its accent on purpose: the repository adds the
    // unaccented variant to the same query, and that is what lets a name
    // stored as `José Pérez` be found by `jose` and one stored as `Jose
    // Perez` be found by `josé`. Normalising here would kill the second case.
    expect(tokensNombre("José Pérez")).toEqual(["josé", "pérez"]);
    expect(tokensNombre("Jose Perez")).toEqual(["jose", "perez"]);
  });

  it("returns a single token for a one-word name", () => {
    // The name rule already forbids a one-word name; this documents that the
    // token list alone cannot tell a full name from a single word, so the
    // service gates the name lookup on `tokens.length >= 2`.
    expect(tokensNombre("Ana")).toEqual(["ana"]);
    expect(tokensNombre("Jhkhpojojoj")).toEqual(["jhkhpojojoj"]);
  });
});

describe("extraerLocalParte", () => {
  it("returns the part before the @, in lower case", () => {
    expect(extraerLocalParte("luchex130688@gmail.com")).toBe("luchex130688");
    expect(extraerLocalParte("LUCHEX130688@Gmail.com")).toBe("luchex130688");
  });

  it("returns the SAME local part for two different domains", () => {
    expect(extraerLocalParte("luchex130688@gmail.com")).toBe(
      extraerLocalParte("luchex130688@hotmail.com")
    );
  });

  it("returns null when there is no @", () => {
    expect(extraerLocalParte("luchex130688")).toBeNull();
    expect(extraerLocalParte("")).toBeNull();
  });

  it("returns null when the local part is empty", () => {
    expect(extraerLocalParte("@gmail.com")).toBeNull();
  });

  it("uses the LAST @, because the local part may legally contain one", () => {
    expect(extraerLocalParte("a@b@gmail.com")).toBe("a@b");
  });
});

describe("trigramas", () => {
  it("returns the 3-character windows of the padded text", () => {
    expect(trigramas("abc")).toEqual(["  a", " ab", "abc", "bc ", "c  "]);
  });

  it("pads with two spaces so the ends are comparable with the middle", () => {
    expect(trigramas("ab")).toEqual(["  a", " ab", "ab ", "b  "]);
  });

  it("keeps the padding windows of an empty text", () => {
    // An empty text is padded to four spaces, which still produces two
    // windows. `similitudDice` is the one that answers 0 for an empty name.
    expect(trigramas("")).toEqual(["   ", "   "]);
    expect(similitudDice("", "Ana Perez")).toBe(0);
  });
});

describe("similitudDice", () => {
  it("is 1 for two identical names", () => {
    expect(similitudDice("Luis Antonio Cocaure Pinto", "Luis Antonio Cocaure Pinto")).toBe(1);
  });

  it("is 1 for the same name written with and without accents", () => {
    expect(similitudDice("José Pérez", "Jose Perez")).toBe(1);
  });

  it("is above the threshold for a name that only differs in one letter", () => {
    const similitud = similitudDice("Luis Antonio Cocaure Pinto", "Luis Antonio Cocaure Pinta");

    expect(similitud).toBeGreaterThan(SIMILITUD_NOMBRE_MIN);
  });

  it("is low for two unrelated names", () => {
    const similitud = similitudDice("Ana Perez", "Carlos Lopez");

    expect(similitud).toBeLessThan(SIMILITUD_NOMBRE_MIN);
  });

  it("is 0 when one of the names is empty", () => {
    expect(similitudDice("", "Ana Perez")).toBe(0);
    expect(similitudDice("Ana Perez", "")).toBe(0);
    expect(similitudDice("", "")).toBe(0);
  });
});

describe("senalesDuplicado", () => {
  const candidato = {
    nombre: "Luis Antonio Cocaure Pinto",
    email: "luchex130688@gmail.com",
    telefono: "76268556",
  };

  it("reports nothing when nothing matches", () => {
    const senales = senalesDuplicado(candidato, {
      nombre: "Maria Fernanda Lopez",
      email: "fernanda@example.com",
      telefono: "71234567",
    });

    expect(senales).toEqual([]);
  });

  it("reports email_local when the local part is the same and the domain is not", () => {
    const senales = senalesDuplicado(candidato, {
      nombre: "Maria Fernanda Lopez",
      email: "luchex130688@hotmail.com",
      telefono: "71234567",
    });

    expect(senales).toEqual(["email_local"]);
  });

  it("reports email_local when the whole e-mail is the same", () => {
    const senales = senalesDuplicado(candidato, {
      nombre: "Maria Fernanda Lopez",
      email: "luchex130688@gmail.com",
      telefono: "71234567",
    });

    expect(senales).toEqual(["email_local"]);
  });

  it("does not report email_local when the local parts differ", () => {
    const senales = senalesDuplicado(candidato, {
      nombre: "Maria Fernanda Lopez",
      email: "luchex130689@hotmail.com",
      telefono: "71234567",
    });

    expect(senales).toEqual([]);
  });

  it("reports telefono when the phone is the same", () => {
    const senales = senalesDuplicado(candidato, {
      nombre: "Maria Fernanda Lopez",
      email: "fernanda@example.com",
      telefono: "76268556",
    });

    expect(senales).toEqual(["telefono"]);
  });

  it("does not report telefono when one of the phones is missing", () => {
    const senales = senalesDuplicado(candidato, {
      nombre: "Maria Fernanda Lopez",
      email: "fernanda@example.com",
      telefono: null,
    });

    expect(senales).toEqual([]);
  });

  it("reports nombre_similar for a name that only differs in one letter", () => {
    const senales = senalesDuplicado(candidato, {
      nombre: "Luis Antonio Cocaure Pinta",
      email: "luchex130689@hotmail.com",
      telefono: "71234567",
    });

    expect(senales).toEqual(["nombre_similar"]);
  });

  it("reports nombre_similar for the same name written with accents", () => {
    const senales = senalesDuplicado(
      { nombre: "José Pérez", email: null, telefono: null },
      { nombre: "Jose Perez", email: null, telefono: null }
    );

    expect(senales).toEqual(["nombre_similar"]);
  });

  it("reports every signal once, from the strongest to the weakest", () => {
    const senales = senalesDuplicado(candidato, {
      nombre: "Luis Antonio Cocaure Pinto",
      email: "luchex130688@hotmail.com",
      telefono: "76268556",
    });

    expect(senales).toEqual(["email_local", "telefono", "nombre_similar"]);
  });
});
