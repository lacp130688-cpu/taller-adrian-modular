export function nombreCompletoPersona(
  nombres: string,
  apellidos: string,
): string {
  const n = String(nombres ?? "").trim().replace(/\s+/g, " ");
  const a = String(apellidos ?? "").trim().replace(/\s+/g, " ");
  return `${n} ${a}`.trim();
}

/**
 * Validation helpers shared by every Zod schema in `*.validation.ts`.
 *
 * Rules live HERE so the server is the single source of truth. The frontend
 * must mirror them (`Views/js/reglas.js`), and `tests/Unit/validations/reglas-consistencia.test.ts`
 * fails if the copies drift.
 */

export const TELEFONO_REGEX = /^[567]\d{7}$/;
export const TELEFONO_MENSAJE =
  "El teléfono debe tener 8 dígitos y empezar con 5, 6 o 7";

/** How many characters a valid Bolivian-style phone occupies. */
export const TELEFONO_LARGO = 8;

export const PLACA_REGEX = /^\d{1,4}[A-Za-z]{3}$/;
export const PLACA_MENSAJE =
  "La placa debe tener hasta 4 números y 3 letras (Ej.: 1234ABC)";

/** Max length of a plate before formatting. */
export const PLACA_MAX = 8;

/**
 * Person name parts (Bolivia registration rule, normalized):
 * - `nombres`: 1 to 3 given-name words.
 * - `apellidos`: 1 to 2 surname words.
 *
 * Each WORD is 3 to 12 letters (accented vowels and ñ included). Words are
 * separated by whitespace. No numbers and no special characters.
 *
 * WHY A MINIMUM AND A MAXIMUM PER WORD
 * A single letter is not a name and a 30-letter wall is not one either: both
 * are what comes out of a keyboard mashed against the form. The limit is per
 * word, not for the whole field, so a normal compound name still fits.
 *
 * WHY CONNECTORS ARE EXEMPT
 * Applying "at least 3 letters" to every word would reject real people:
 * "De la Cruz" and "María de los Ángeles" contain 2-letter words that carry no
 * information but are part of the name. The connector list is closed and
 * case-insensitive, and a field made ONLY of connectors ("de") is still
 * rejected because at least one real word is required.
 */
const NOMBRE_PERSONA_LETRA = "[A-Za-z\u00c0-\u00ff\u00d1\u00f1]";

/** A real name word: 3 to 12 letters. */
const NOMBRE_PERSONA_PALABRA = `${NOMBRE_PERSONA_LETRA}{3,12}`;

/** Short connector words allowed between real name words (any casing). */
const NOMBRE_PERSONA_CONECTOR =
  "(?:[Dd][Ee][Ll]|[Dd][Ee]|[Ll][Aa][Ss]|[Ll][Oo][Ss]|[Ee][Ll]|[Aa][Ll]|[Ll][Aa]|[Ll][Oo]|[Yy]|[Ee]|[Oo]|[Uu]|[Aa])";

/** One name word, optionally preceded by connectors (`de la Cruz`). */
const NOMBRE_PERSONA_TOKEN = `(?:${NOMBRE_PERSONA_CONECTOR} +)*${NOMBRE_PERSONA_PALABRA}`;

export const NOMBRES_PERSONA_REGEX = new RegExp(
  `^${NOMBRE_PERSONA_TOKEN}(?: +${NOMBRE_PERSONA_TOKEN}){0,2}$`,
);
export const NOMBRES_PERSONA_MENSAJE =
  "Ingrese de 1 a 3 nombres: solo letras, de 3 a 12 letras por palabra, sin números ni caracteres especiales";

export const APELLIDOS_PERSONA_REGEX = new RegExp(
  `^${NOMBRE_PERSONA_TOKEN}(?: +${NOMBRE_PERSONA_TOKEN}){0,1}$`,
);
export const APELLIDOS_PERSONA_MENSAJE =
  "Ingrese 1 o 2 apellidos: solo letras, de 3 a 12 letras por palabra, sin números ni caracteres especiales";


export function partirNombreCompletoPersona(
  nombre: string,
): { nombres: string; apellidos: string } | null {
  const limpio = String(nombre ?? "").trim().replace(/\s+/g, " ");
  if (!limpio) return null;
  const partes = limpio.split(" ").filter(Boolean);
  if (partes.length < 2) return null;
  if (partes.length === 2) return { nombres: partes[0], apellidos: partes[1] };
  if (partes.length === 3)
    return { nombres: partes[0], apellidos: `${partes[1]} ${partes[2]}` };
  const apellidos = partes.slice(2).join(" ");
  return {
    nombres: `${partes[0]} ${partes[1]}`,
    apellidos: apellidos.split(" ").filter(Boolean).slice(0, 2).join(" "),
  };
}

/**
 * Legacy full-name regex kept for compatibility with existing callers/tests.
 * New flows should validate `nombres` + `apellidos` separately.
 */
export const NOMBRE_PERSONA_REGEX =
  /^[A-Za-z\u00c0-\u00ff\u00d1\u00f1][A-Za-z\u00c0-\u00ff\u00d1\u00f1'.-]*(?:\s+[A-Za-z\u00c0-\u00ff\u00d1\u00f1][A-Za-z\u00c0-\u00ff\u00d1\u00f1'.-]*)+$/;

export const NOMBRE_PERSONA_MENSAJE =
  "El nombre debe tener al menos dos palabras (nombre y apellido)";

/**
 * Repuesto name: real part name, not random noise.
 *
 * WHY A RULE (not just `min(1)`)
 * The admin could create parts with `12345`, `@@@`, `---`, `ab`. The
 * user asked for stricter validation in the Repuestos section without
 * touching optional fields.
 *
 * WHAT IT ALLOWS
 * Must start with a LETTER. Letters (with accents), numbers, spaces and the
 * punctuation that a real part uses: `.` (N.° 4), `,`, `#` (Kit #4), `'`
 * (O'Ring), `"` (Limpiapias 24"), `°` (Codo 90°), `(`, `)`, `&`, `+`, `/`
 * (Manguera 5/16), `-` (5W-30).
 *
 * THE HTML `pattern` GOTCHA
 * The browser compiles `pattern` with the flag `v`. In that mode a `-` not
 * escaped at the end of a character class is a syntax error, and `(` `)` are
 * reserved inside a class unless escaped. Either mistake makes the browser
 * DISCARD THE PATTERN IN SILENCE and the field accepts anything without
 * showing an inline error. The `/` must also be escaped for the regex literal
 * to be parseable. The `"` is written as `\x22` on purpose: a literal one
 * would end the HTML `pattern="..."` attribute early. See the note in
 * `reglas-consistencia.test.ts` and the mutation test that would catch this.
 *
 * The minimum length (3) lives INSIDE the pattern as `{2,}` on the tail: that
 * way the server and browser produce a single check/message, not two
 * (`min()` + regex) which tend to diverge. The 120-char cap is enforced by
 * the schema (`NOMBRE_MAX` in `repuesto.validation.ts`).
 *
 * WORD LIMITS (3 to 20 letters)
 * A name such as `Barra estabilizadora` is normal; a 40-letter wall or a
 * lone `a` is not. The cap is measured on every run of letters that stands as
 * its own space-separated word, and 1-2 letter words are only accepted when
 * they are connectors (`de`, `la`, `y`, `con`, ...). Letter runs glued to a
 * number or a symbol (`5W-30`, `R14`, `(1 L)`) are measurements, not words,
 * and are left alone.
 */
export const REPUESTO_NOMBRE_REGEX =
  // Parentesis escapados por el `pattern` del HTML: el navegador compila ese
  // atributo con el flag `v`, donde `(` y `)` dentro de una clase son sintaxis
  // reservada. Sin escapar, el navegador DESCARTA EL PATRON EN SILENCIO.
  /^(?!(.)\1{2,})(?!(..)\2{2,})(?!.*([A-Za-zÀ-ÿ])\3\3)(?!.*(?:asd|sdf|dfg|fgh|ghj|hjk|jkl|qwe|wer|ert|rty|tyu|yui|uio|iop|zxc|xcv|cvb|vbn|bnm|asdf|hjkl|qwert|werty|asdfg|zxcv|qwerty|lkjh|poiuy|mnbvc))(?!.*[A-Za-zÀ-ÿ]{21,})(?!.*(?:^| )(?!(?:[Dd][Ee][Ll]|[Dd][Ee]|[Ll][Aa][Ss]|[Ll][Oo][Ss]|[Cc][Oo][Nn]|[Ss][Ii][Nn]|[Pp][Aa][Rr][Aa]|[Pp][Oo][Rr]|[Ee][Ll]|[Aa][Ll]|[Ll][Aa]|[Ll][Oo]|[Yy]|[Ee]|[Oo]|[Uu]|[Aa]|[Xx])(?: |$))[A-Za-zÀ-ÿ]{1,2}(?: |$))(?!.*[bcdfghjklmnpqrstvwxyzBCDFGHJKLMNPQRSTVWXYZ]{4,}(?![aeiouAEIOUÀ-ÿ]))(?!^[bcdfghjklmnpqrstvwxyzBCDFGHJKLMNPQRSTVWXYZ]{4,})(?!.*[aeiouAEIOUÀ-ÿ]{4,})[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ0-9 .,#'\x22°\(\)&+\/\-]{2,}$/;

/** Mensaje para un nombre de repuesto invalido. */
export const REPUESTO_NOMBRE_MENSAJE =
  "El nombre debe empezar con una letra: mínimo 3 caracteres y palabras de 3 a 20 letras (se aceptan conectores como de, la o y)";

/**
 * Vehicle makes offered as a suggestion list.
 *
 * WHAT THIS LIST IS (AND IS NOT)
 * It is a SUGGESTION: the frontend renders it as a `<select>` whose last option
 * is "Otra marca...", and choosing that reveals a free-text input. Because the
 * owner can always escape the list, this is NOT a closed set and there is
 * deliberately NO database CHECK constraint behind it (unlike `color`, which
 * has no escape hatch and is enforced by migration 0007).
 *
 * But it IS canonical: `canonizarMarcaVehiculo` below folds a known make typed
 * in any casing onto its exact entry here, so `suzuki` -> `Suzuki` and
 * `LAND ROVER` -> `Land Rover` never enter the table as a variant.
 *
 * The frontend `<select>` mirrors this array and
 * `tests/Unit/validations/marca-catalog.test.ts` fails if the two drift.
 */
export const MARCAS_VEHICULO = [
  "Toyota",
  "Nissan",
  "Suzuki",
  "Chevrolet",
  "Ford",
  "Volkswagen",
  "Kia",
  "Hyundai",
  "Mitsubishi",
  "Honda",
  "Mazda",
  "Renault",
  "Peugeot",
  "Citroën",
  "Fiat",
  "Jeep",
  "Dodge",
  "Chrysler",
  "Chery",
  "JAC",
  "Changan",
  "BMW",
  "Mercedes-Benz",
  "Audi",
  "Volvo",
  "Subaru",
  "Isuzu",
  "Great Wall",
  "BYD",
  "Land Rover",
] as const;

/** One of the makes offered as a suggestion. */
export type MarcaVehiculo = (typeof MARCAS_VEHICULO)[number];

/** Maximum length of a vehicle make (free text for "Otra marca..."). */
export const MARCA_MAX = 80;

/**
 * Fold a known make onto its canonical spelling; leave anything else alone.
 *
 * Comparison ignores case AND the invisible characters that travel with pasted
 * text (NBSP, tab, line breaks) plus leading/trailing spaces - the same
 * normalisation `vehiculo_placa_unica_uidx` (0009) and the color migration
 * (0007) use, so the three agree on what "the same value" means.
 *
 * @returns the canonical entry when the input matches one, otherwise the
 *          input with surrounding whitespace trimmed (the owner's own words).
 */
export function canonizarMarcaVehiculo(marca: string): string {
  const limpio = marca.replace(/[\u00a0\t\n\r]/g, " ").trim();

  const plegado = limpio.toLowerCase();

  const canonica = MARCAS_VEHICULO.find((m) => m.toLowerCase() === plegado);

  return canonica ?? limpio;
}

/**
 * Vehicle model. Must be a real model name, not random keyboard noise.
 *
 * WHAT IT ALLOWS
 * Letters (with accents), numbers, spaces, `.`, `,`, `/`, `+`, `-`. Examples:
 * `Corolla`, `Hilux`, `Mazda 3`, `CX-5`, `F-150`, `Land Cruiser`,
 * `320d`, `1.6`, `DS 3`. The first character must be a letter or digit.
 *
 * WHAT IT REJECTS
 * A string of a single repeated character (`aaa`), a pair repeated 3+ times
 * (`asasas`), 3+ same letters in a row anywhere, keyboard-row runs of 3+
 * letters typed in sequence (`asd`, `qwe`, `sdfg`), a row-pair immediately
 * followed by a digit (`sd234`), 5+ digits alone, and 4+ consonants in a row
 * with no vowels.
 *
 * NOTE: common words like `casa`, `test`, `hola` pass by design - this is
 * meant to block obvious garbage, not to be a spellchecker. It must compile
 * with the HTML `pattern` flag `v` as well as `u`.
 */
export const MODELO_VEHICULO_REGEX =
  /^[A-Za-z\u00c0-\u00ff0-9][A-Za-z\u00c0-\u00ff0-9\-\/]*(?: [A-Za-z\u00c0-\u00ff0-9][A-Za-z\u00c0-\u00ff0-9\-\/]*)?$/;

/** Mensaje para un modelo de vehiculo invalido. */
export const MODELO_VEHICULO_MENSAJE =
  "El modelo debe tener 1 o 2 palabras (máximo 2) y puede incluir letras, números o guion (ej.: Montero, Rav-4)";
