/**
 * Deteccion de posibles clientes duplicados: funciones PURAS.
 *
 * POR QUE UN ARCHIVO PROPIO Y SIN BASE DE DATOS
 * Un cliente se registro dos veces con dos correos que comparten la parte
 * local (`luchex130688@gmail.com` y `luchex130688@hotmail.com`). Esa parte
 * local es la seccion del correo que elige el usuario y que el dominio no
 * controla: dos personas distintas pueden escribir el mismo prefijo en
 * dominios distintos. Detectar eso es una REGLA de negocio, no una consulta,
 * asi que vive aqui como funciones puras: sin Supabase, sin Next, sin
 * efectos secundarios. El servicio decide cuando aplicarlas y el repositorio
 * decide como leer los datos.
 *
 * POR QUE LA COMPARACION DE NOMBRES NO ES EXACTA
 * Un homonimo es legitimo: "Juan Perez" y "Juan Perez" pueden ser dos personas
 * distintas (padre e hijo, por ejemplo), y bloquear un alta por eso seria un
 * falso positivo. Por eso el
 * nombre solo aporta una senal DE ADVERTENCIA, nunca un bloqueo por si sola.
 *
 * LA DIFERENCIA ENTRE UNA SENAL FUERTE Y UNA DEBIL
 *   - FUERTE  (`email_local`, `telefono`): el mismo contacto apunta al mismo
 *     cliente. Bloquea el registro publico.
 *   - DEBIL   (`nombre_similar`): el nombre se parece. Solo avisa al
 *     administrador, que puede forzar la creacion si son dos personas
 *     distintas.
 */

/** Senal que relaciona a un cliente candidato con el registro en curso. */
export type SenalDuplicado = "email_local" | "telefono" | "nombre_similar";

/**
 * Cliente ya existente que podria ser la misma persona que se esta
 * registrando o creando.
 */
export interface CandidatoDuplicado {
  id: number;
  nombre: string;
  email: string | null;
  telefono: string | null;
  /** Senales que lo relacionan con el registro en curso. */
  senales: SenalDuplicado[];
}

/**
 * Umbral de similitud de nombres (coeficiente de Dice sobre trigramas).
 *
 * 0.8 es un umbral conservador a proposito. Por debajo, dos personas
 * distintas pueden parecerse por casualidad (comparten el nombre de pila y
 * la inicial del apellido, por ejemplo); por encima, el parecido ya no es
 * casualidad y lo razonable es que el administrador lo revise.
 */
export const SIMILITUD_NOMBRE_MIN = 0.8;

/**
 * Normaliza un nombre para poder compararlo.
 *
 * Baja a minusculas, elimina los diacriticos y colapsa los espacios
 * repetidos. El paso por diacriticos es lo que hace que `José Pérez` y
 * `Jose Perez` sean la MISMA cadena: el taller escribe el nombre sin tilde
 * unas veces y con tilde otras, y un nombre duplicado no puede depender de
 * como se escribio.
 */
export function normalizarNombre(nombre: string): string {
  return nombre
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Palabras de un nombre, tal como se escribieron (solo en minusculas y sin
 * espacios de mas), listas para buscar en la base de datos.
 *
 * LOS DIACRITICOS SE CONSERVAN A PROPOSITO. La busqueda tiene que encontrar
 * la fila tanto si el nombre se guardo como `José Pérez` como si se guardo
 * como `Jose Perez`: Postgres, sin la extension `unaccent`, compara los
 * acentos letra por letra, asi que `nombre.ilike.%jose%` NO encuentra
 * `José`. Por eso el token viaja CON su tilde y el repositorio agrega
 * ademas, a la misma consulta, la variante sin tilde. Si aqui se normalizara,
 * el nombre guardado con tilde no se encontraria nunca y la senal
 * `nombre_similar` quedaria muerta para el caso mas comun en castellano.
 *
 * Descarta las palabras de un solo caracter (no distinguen nada) y no repite
 * ninguna (dos veces la misma palabra no aporta informacion).
 */
export function tokensNombre(nombre: string): string[] {
  const palabras = nombre.toLowerCase().replace(/\s+/g, " ").trim().split(" ");
  const tokens: string[] = [];

  for (const palabra of palabras) {
    if (palabra.length < 2) {
      continue;
    }

    if (tokens.indexOf(palabra) === -1) {
      tokens.push(palabra);
    }
  }

  return tokens;
}

/**
 * Parte local de un correo: lo que va antes del ULTIMO `@`.
 *
 * Se usa el ultimo `@` y no el primero porque una direccion puede llevar
 * un `@` en la parte local (`"a@b"@gmail.com` es legal). La parte local se
 * devuelve en minusculas y sin espacios.
 *
 * @returns la parte local, o `null` si el valor no es un correo (no tiene
 *          `@`) o si la parte local esta vacia.
 */
export function extraerLocalParte(email: string): string | null {
  const limpio = email.trim();
  const indice = limpio.lastIndexOf("@");

  if (indice === -1) {
    return null;
  }

  const local = limpio.slice(0, indice).trim().toLowerCase();

  if (local.length === 0) {
    return null;
  }

  return local;
}

/**
 * Trigramas de un texto: ventanas de tres caracteres.
 *
 * El texto se envuelve con dos espacios a cada lado para que las palabras
 * del principio y del final produzcan trigramas comparables con los del
 * medio (asi "jose" y "jose maria" comparten trigramas y no parecen dos
 * nombres distintos).
 */
export function trigramas(texto: string): string[] {
  const relleno = `  ${texto}  `;
  const resultado: string[] = [];

  for (let i = 0; i + 3 <= relleno.length; i += 1) {
    resultado.push(relleno.slice(i, i + 3));
  }

  return resultado;
}

/**
 * Coeficiente de Dice entre dos textos: `2 * |A n B| / (|A| + |B|)`.
 *
 * A y B son los conjuntos de trigramas de cada texto. Da 1 para textos
 * identicos y baja rapido cuando los textos no se parecen. La comparacion
 * es insensible a mayusculas y a acentos, porque el nombre que se busca
 * puede estar escrito de otra forma en la base de datos.
 *
 * @returns 0 cuando alguno de los dos textos esta vacio.
 */
export function similitudDice(a: string, b: string): number {
  const normalizadoA = normalizarNombre(a);
  const normalizadoB = normalizarNombre(b);

  if (normalizadoA.length === 0 || normalizadoB.length === 0) {
    return 0;
  }

  const conjuntoA = new Set(trigramas(normalizadoA));
  const conjuntoB = new Set(trigramas(normalizadoB));

  if (conjuntoA.size === 0 || conjuntoB.size === 0) {
    return 0;
  }

  let comunes = 0;

  conjuntoA.forEach((trigrama) => {
    if (conjuntoB.has(trigrama)) {
      comunes += 1;
    }
  });

  return (2 * comunes) / (conjuntoA.size + conjuntoB.size);
}

/**
 * Senales que relacionan a un cliente existente con el registro en curso.
 *
 * El orden es fijo (de la senal mas fuerte a la mas debil) y no hay senales
 * repetidas.
 *
 *   - `email_local`: ambos correos tienen parte local y son IGUALES. El
 *     dominio puede ser distinto, porque lo que el usuario elige es la parte
 *     local: `luchex130688@gmail.com` y `luchex130688@hotmail.com` apuntan a
 *     la misma persona. Un correo identico tambien coincide.
 *   - `telefono`: ambos telefonos existen y son iguales.
 *   - `nombre_similar`: los nombres normalizados se parecen lo suficiente.
 */
export function senalesDuplicado(
  candidato: { nombre: string; email: string | null; telefono: string | null },
  entrada: { nombre: string; email: string | null; telefono: string | null }
): SenalDuplicado[] {
  const senales: SenalDuplicado[] = [];

  const localCandidato = candidato.email === null ? null : extraerLocalParte(candidato.email);
  const localEntrada = entrada.email === null ? null : extraerLocalParte(entrada.email);

  if (localCandidato !== null && localEntrada !== null && localCandidato === localEntrada) {
    senales.push("email_local");
  }

  if (
    candidato.telefono !== null &&
    candidato.telefono !== undefined &&
    entrada.telefono !== null &&
    entrada.telefono !== undefined &&
    candidato.telefono === entrada.telefono
  ) {
    senales.push("telefono");
  }

  if (similitudDice(candidato.nombre, entrada.nombre) >= SIMILITUD_NOMBRE_MIN) {
    senales.push("nombre_similar");
  }

  return senales;
}
