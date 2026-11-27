/**
 * Zod schemas for the `repuesto_insumo` resource (the parts catalogue).
 *
 * See `cliente.validation.ts` for the folder-wide conventions (strict objects,
 * Spanish validation messages, `Update = Create.partial()`).
 */
import { z } from "zod";

import { TIPOS_REPUESTO } from "@/types/api";
import {
  REPUESTO_NOMBRE_MENSAJE,
  REPUESTO_NOMBRE_REGEX,
} from "@/application/helpers/validations/reglas";

const NOMBRE_MAX = 120;
const MARCA_MAX = 80;
const NRO_PARTE_MAX = 80;
const TAMANO_MAX = 40;
const MODELO_APLICA_MAX = 200;
const UNIDAD_MEDIDA_MAX = 30;

/**
 * Techos numericos. No son capricho: un valor mas grande que la columna hace
 * fallar el INSERT en Postgres con `22003`, que el panel mostraba como un 500
 * sin explicacion. Un techo en el schema convierte ese 500 en un 400 que dice
 * QUE campo esta mal.
 */
const PRECIO_MAX = 100_000;
const ENTERO_MAX = 999_999;

/** Campo de texto opcional con trim y tope de longitud. */
function textoOpcional(etiqueta: string, max: number) {
  return z
    .string({
      invalid_type_error: `${etiqueta} debe ser texto`,
    })
    .trim()
    .max(max, `${etiqueta} no puede superar ${max} caracteres`)
    .nullish();
}

/**
 * Turns a numeric string into a number; see `vehiculo.validation.ts`.
 *
 * Una cadena VACIA se trata como "no vino": en un formulario, dejar el recuadro
 * en blanco es no mandar nada, no mandar cero. Asi el mensaje para un campo
 * obligatorio vacio es "es obligatorio" (y no "debe ser un numero", que no
 * explica nada), y un tope vacio sigue significando "sin tope".
 */
function toNumberCandidate(value: unknown): unknown {
  if (typeof value === "string") {
    const texto = value.trim();

    return texto.length > 0 ? Number(texto) : undefined;
  }

  return value;
}

/**
 * Precio OBLIGATORIO con un mínimo de 1.
 *
 * Un repuesto se compra por algo: 0 no es un precio, y menos de 1 tampoco.
 * Mezclar un precio de compra casi nulo con un precio de venta real esconde el
 * margen. Una cadena vacía se trata como "no vino", así el mensaje para el
 * recuadro vacío es "es obligatorio" y no "debe ser un número".
 */
function precioRequerido(etiqueta: string, max: number) {
  return z.preprocess(
    toNumberCandidate,
    z
      .number({
        required_error: `${etiqueta} es obligatorio`,
        invalid_type_error: `${etiqueta} debe ser un número`,
      })
      .min(1, `${etiqueta} debe ser mayor o igual a 1`)
      .max(max, `${etiqueta} no puede superar ${max}`)
  );
}

/**
 * Tope de cantidad opcional y positivo: `null`/ausente = sin tope. Acepta un
 * número o un string numérico (el formulario manda texto) y rechaza cero o
 * negativos, porque un tope de cero no tiene sentido: para "sin tope" se usa
 * `null`.
 */
function topePositivoOpcional(etiqueta: string) {
  return z.preprocess(
    toNumberCandidate,
    z
      .number({
        invalid_type_error: `${etiqueta} debe ser un número`,
      })
      .positive(`${etiqueta} debe ser mayor que cero`)
      .max(ENTERO_MAX, `${etiqueta} no puede superar ${ENTERO_MAX}`)
      .nullish()
  );
}

/**
 * Cross-field rule: the selling price must be STRICTLY ABOVE the buying price.
 *
 * The rule is stated from the selling side on purpose: "venta > compra" is the
 * business sentence, and "compra > venta" is the condition that is rejected.
 *
 * A schema can only judge what the payload actually carries, so it stays silent
 * when one of the two prices is absent. On a PATCH that is the common case (only
 * one field changes), which is why `RepuestoService.actualizar` re-checks the
 * merged row; this refinement is the fast gate for a full create payload.
 */
function preciosOrdenados(
  data: { precio_compra?: number; precio_venta?: number },
  ctx: z.RefinementCtx
): void {
  if (data.precio_compra === undefined || data.precio_venta === undefined) return;

  if (data.precio_compra >= data.precio_venta) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["precio_venta"],
      message: "Debe ser mayor que el precio de compra",
    });
  }
}

/**
 * Shape shared by create and update. Kept as a plain `ZodObject` so `.partial()`
 * below still works: a schema that has already been refined is a `ZodEffects`
 * and cannot be made partial.
 */
const repuestoBaseSchema = z
  .object({
    // El nombre es lo UNICO que identifica al item: tiene que empezar con una
    // letra y no puede ser solo numeros o simbolos. La regla vive en
    // `reglas.ts` porque el panel la escribe en el `pattern` del HTML y las dos
    // copias tienen que decir lo mismo (las compara
    // `reglas-consistencia.test.ts`).
    nombre: z
      .string({
        required_error: "El nombre es obligatorio",
        invalid_type_error: "El nombre debe ser texto",
      })
      .trim()
      .max(NOMBRE_MAX, `El nombre no puede superar ${NOMBRE_MAX} caracteres`)
      .regex(REPUESTO_NOMBRE_REGEX, REPUESTO_NOMBRE_MENSAJE),

    tipo: z.enum(TIPOS_REPUESTO, {
      // Derived from the array so the message can never drift from the taxonomy.
      message: `El tipo debe ser uno de: ${TIPOS_REPUESTO.join(", ")}`,
    }),

    marca: textoOpcional("La marca", MARCA_MAX),

    nro_parte: textoOpcional("El número de parte", NRO_PARTE_MAX),

    tamano: textoOpcional("El tamaño", TAMANO_MAX),

    modelo_aplica: textoOpcional("El modelo donde aplica", MODELO_APLICA_MAX),

    unidad_medida: textoOpcional("La unidad de medida", UNIDAD_MEDIDA_MAX),

    stock_minimo: z.preprocess(
      toNumberCandidate,
      z
        .number({
          required_error: "El stock mínimo es obligatorio",
          invalid_type_error: "El stock mínimo debe ser un número",
        })
        .int("El stock mínimo debe ser un número entero")
        .min(1, "El stock mínimo debe ser entre 1 y 15")
        .max(15, "El stock mínimo debe ser entre 1 y 15")
    ),

    precio_compra: precioRequerido("El precio de compra", PRECIO_MAX),

    precio_venta: z.preprocess(
      toNumberCandidate,
      z
        .number({
          required_error: "El precio de venta es obligatorio",
          invalid_type_error: "El precio de venta debe ser un número",
        })
        .min(1, "El precio de venta debe ser mayor o igual a 1")
        .max(PRECIO_MAX, `El precio de venta no puede superar ${PRECIO_MAX}`)
    ),

    cantidad_maxima: topePositivoOpcional("El tope por orden"),
  })
  .strict();

/** Create payload for `POST /repuestos`. */
export const RepuestoInsumoCreateSchema = repuestoBaseSchema.superRefine(preciosOrdenados);

/**
 * Update payload for `PUT|PATCH /repuestos/:id`.
 * `id` and `created_at` are not part of the schema and are rejected.
 *
 * The ordering rule also runs here, but only when BOTH prices travel in the
 * payload; otherwise the service compares against the stored row.
 */
export const RepuestoInsumoUpdateSchema = repuestoBaseSchema
  .partial()
  .superRefine(preciosOrdenados);

/** Validated create payload. */
export type RepuestoInsumoCreateInput = z.infer<typeof RepuestoInsumoCreateSchema>;

/** Validated update payload. */
export type RepuestoInsumoUpdateInput = z.infer<typeof RepuestoInsumoUpdateSchema>;