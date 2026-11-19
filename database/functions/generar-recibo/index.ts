/**
 * `POST /functions/v1/generar-recibo` - renders a service order as a plain text
 * receipt.
 *
 * This is the only function that produces something a human reads and prints,
 * so the formatting decisions below are deliberate:
 *
 *   - It is NOT a fiscal document. The spec is explicit that the workshop has
 *     not been issued a fiscalisation regime, so claiming otherwise would be a
 *     false statement on a document people keep. The footer says so, in the
 *     document itself, not only in the API metadata.
 *   - Prices come from the FROZEN `consumo.precio_unitario`, never from the
 *     current catalogue price. Re-reading `repuesto_insumo.precio_venta` at
 *     print time would rewrite history every time a price changes, which is the
 *     exact failure the frozen column exists to prevent (rules 21, 22).
 *   - Money is rounded once, at the total, and formatted with a fixed two
 *     decimals so a sum of 0.1 + 0.2 can never print as 0.30000000000000004.
 *
 * Access: any authenticated caller may generate a receipt (it is a read).
 * Write operations are what require ADMIN; row level visibility is enforced by
 * the database policies, exactly as in the Next REST API.
 *
 * Only CONCLUDED orders are receipted: while an order is open its labor, time
 * and materials can still change, so a receipt would be a snapshot of a moving
 * target. Concluding (and reopening, if a correction is needed) is a REST
 * concern; this function only enforces the final state.
 */
import { serve } from "jsr:@supabase/functions-js/edge-runtime.d.ts";

import { getUser, requireAuth } from "../_shared/auth.ts";
import { handleOptions } from "../_shared/cors.ts";
import { createDbClient } from "../_shared/db.ts";
import type {
  ClienteRow,
  ConsumoConRepuesto,
  ServicioMecanicoRow,
  VehiculoRow,
} from "../_shared/db.ts";
import { created, handleError, HttpError, parseJsonBody } from "../_shared/response.ts";

/** Width of the `=` rules. 64 characters fits an 80 column receipt. */
const LINE_WIDTH = 64;

/** Column the right aligned values start at, for `label: value` rows. */
const LABEL_WIDTH = 16;

/** Metadata returned next to the rendered text. */
interface ReciboMeta {
  id_servicio: number;
  total_materiales: number;
  mano_obra: number;
  total_servicio: number;
  /** ISO 8601 timestamp of when the receipt was issued. */
  fecha: string;
}

serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return handleOptions(req);
  }

  if (req.method !== "POST") {
    return handleError(
      HttpError.badRequest("Método no permitido", [
        "Este endpoint solo acepta peticiones POST.",
      ])
    );
  }

  try {
    requireAuth(await getUser(req));

    const body = await parseJsonBody(req);
    const idServicio = parseId(body["id_servicio"], "El id del servicio");

    const supabase = createDbClient();

    // 1. The service order must exist: a receipt without it is meaningless.
    const { data: servicio, error: servicioError } = await supabase
      .from("servicio_mecanico")
      .select("*")
      .eq("id", idServicio)
      .maybeSingle();

    if (servicioError !== null) {
      throw new Error(`Error al cargar el servicio: ${servicioError.message}`);
    }

    if (servicio === null) {
      throw HttpError.notFound("Servicio no encontrado", [
        `No existe un servicio con el id ${idServicio}.`,
      ]);
    }

    // A receipt is the proof of a FINISHED job: an open order can still change,
    // so issuing one now would produce a document that stops matching the order.
    if (servicio.concluido_at === null || servicio.concluido_at === undefined) {
      throw HttpError.conflict(
        "La orden de servicio aún no está concluida. Concluí el trabajo antes de generar el recibo."
      );
    }

    // 2. Vehicle, then the customer behind it: the receipt is addressed to a
    //    person, so the chain is walked instead of trusting a single join.
    const { data: vehiculo, error: vehiculoError } = await supabase
      .from("vehiculo")
      .select("*")
      .eq("id", servicio.id_vehiculo)
      .maybeSingle();

    if (vehiculoError !== null) {
      throw new Error(`Error al cargar el vehiculo: ${vehiculoError.message}`);
    }

    if (vehiculo === null) {
      throw HttpError.notFound("Vehiculo no encontrado", [
        `No existe un vehiculo con el id ${servicio.id_vehiculo}.`,
      ]);
    }

    const { data: cliente, error: clienteError } = await supabase
      .from("cliente")
      .select("*")
      .eq("id", vehiculo.id_cliente)
      .maybeSingle();

    if (clienteError !== null) {
      throw new Error(`Error al cargar el cliente: ${clienteError.message}`);
    }

    if (cliente === null) {
      throw HttpError.notFound("Cliente no encontrado", [
        `No existe un cliente con el id ${vehiculo.id_cliente}.`,
      ]);
    }

    // 3. Materials, with the part name resolved in a second read.
    const consumos = await cargarConsumos(supabase, idServicio);

    // 4. Totals, rounded once.
    const totalMateriales = calcularTotalMateriales(consumos);
    const totalServicio = calcularTotalServicio(servicio.mano_obra, totalMateriales);

    const emitidoEn = new Date();
    const contenido = renderizarRecibo({
      idServicio,
      servicio,
      vehiculo,
      cliente,
      consumos,
      totalMateriales,
      emitidoEn,
    });

    const meta: ReciboMeta = {
      id_servicio: idServicio,
      total_materiales: totalMateriales,
      mano_obra: servicio.mano_obra,
      total_servicio: totalServicio,
      fecha: emitidoEn.toISOString(),
    };

    return created({ contenido, meta }, "Recibo generado correctamente");
  } catch (error) {
    return handleError(error);
  }
});

// ---------------------------------------------------------------------------
// Data access
// ---------------------------------------------------------------------------

/**
 * Loads the consumption lines of a service order, each with its part name.
 *
 * The names are resolved with a second `in` query rather than a PostgREST embed
 * because the embed returns a nullable nested object, and a missing name must
 * not make the whole receipt fail - it degrades to an empty string.
 */
async function cargarConsumos(
  supabase: ReturnType<typeof createDbClient>,
  idServicio: number
): Promise<ConsumoConRepuesto[]> {
  const { data: consumos, error: consumoError } = await supabase
    .from("consumo")
    .select("*")
    .eq("id_servicio", idServicio)
    .order("id", { ascending: true });

  if (consumoError !== null) {
    throw new Error(`Error al cargar los consumos: ${consumoError.message}`);
  }

  if (consumos === null || consumos.length === 0) {
    return [];
  }

  const repuestoIds = consumos.map((consumo) => consumo.id_repuesto);

  const { data: repuestos, error: repuestoError } = await supabase
    .from("repuesto_insumo")
    .select("*")
    .in("id", repuestoIds);

  if (repuestoError !== null) {
    throw new Error(`Error al cargar los repuestos: ${repuestoError.message}`);
  }

  const nombrePorId = new Map<number, string>();

  for (const repuesto of repuestos ?? []) {
    nombrePorId.set(repuesto.id, repuesto.nombre);
  }

  return consumos.map((consumo) => ({
    ...consumo,
    repuesto_nombre: nombrePorId.get(consumo.id_repuesto) ?? "",
  }));
}

// ---------------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------------

/**
 * Rounds to two decimals, half away from zero.
 *
 * Mirrors `redondearMoneda` in `lib/utils/costos.ts`. Duplicated rather than
 * imported because that module reaches `lib/` through the `@/` alias, which
 * Deno cannot resolve. `Number.EPSILON` nudges values such as `1.005` that sit
 * just below the representable midpoint so they round the way a human expects.
 */
function redondearMoneda(valor: number): number {
  if (!Number.isFinite(valor)) {
    return 0;
  }

  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

/** Sum of `cantidad * precio_unitario` over every consumption line. */
function calcularTotalMateriales(consumos: ConsumoConRepuesto[]): number {
  const total = consumos.reduce(
    (acumulado, consumo) => acumulado + consumo.cantidad * consumo.precio_unitario,
    0
  );

  return redondearMoneda(total);
}

/** `mano_obra + total_materiales`, rounded once more to kill float dust. */
function calcularTotalServicio(manoObra: number, totalMateriales: number): number {
  return redondearMoneda(manoObra + totalMateriales);
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

interface ReciboInput {
  idServicio: number;
  servicio: ServicioMecanicoRow;
  vehiculo: VehiculoRow;
  cliente: ClienteRow;
  consumos: ConsumoConRepuesto[];
  totalMateriales: number;
  emitidoEn: Date;
}

/**
 * Renders the receipt as plain text.
 *
 * Built as an array of lines and joined with `\n` (never `console.log`) because
 * the result has to travel as a JSON string: line endings inside a JSON payload
 * must stay predictable for the client that prints them.
 */
function renderizarRecibo(input: ReciboInput): string {
  const { servicio, vehiculo, cliente, consumos, totalMateriales, emitidoEn } = input;

  const lineas: string[] = [
    regla("="),
    centrar("TALLER ADRIAN", LINE_WIDTH),
    centrar("RECIBO INTERNO DE SERVICIO", LINE_WIDTH),
    regla("="),
    "",
    fila("Recibo N°:", `R-${String(input.idServicio).padStart(6, "0")}`),
    fila("Fecha:", formatearFechaHora(emitidoEn)),
    "",
    seccion("DATOS DEL CLIENTE"),
    fila("Cliente:", nombreCompleto(cliente)),
    fila("Telefono:", cliente.telefono ?? "-"),
    fila("Email:", cliente.email ?? "-"),
    "",
    seccion("DATOS DEL VEHICULO"),
    fila("Placa:", vehiculo.placa),
    fila("Marca:", vehiculo.marca ?? "-"),
    fila("Modelo:", vehiculo.modelo ?? "-"),
    // `anio` is the column name, kept verbatim - see the row types in db.ts.
    fila("Anio:", vehiculo.anio === null ? "-" : String(vehiculo.anio)),
    "",
    seccion("DETALLE DE SERVICIOS"),
    fila("Servicio:", servicio.descripcion ?? "-"),
    fila("Fecha:", formatearFecha(servicio.fecha)),
    fila("Mano de Obra:", formatearMoneda(servicio.mano_obra)),
    "",
    seccion("REPUESTOS Y CONSUMOS"),
  ];

  if (consumos.length === 0) {
    lineas.push("(sin repuestos aplicados)", "");
  } else {
    lineas.push(encabezadoConsumos());
    lineas.push(regla("-"));

    for (const [indice, consumo] of consumos.entries()) {
      lineas.push(filaConsumo(indice + 1, consumo));
    }

    lineas.push(regla("-"));
    lineas.push(
      `${"TOTAL MATERIALES".padEnd(LABEL_WIDTH + 2)}${alinearDerecha(
        formatearMoneda(totalMateriales),
        LINE_WIDTH - LABEL_WIDTH - 2
      )}`
    );
  }

  lineas.push(
    "",
    seccion("TOTALES"),
    fila("Total Materiales:", formatearMoneda(totalMateriales)),
    fila("Mano de Obra:", formatearMoneda(servicio.mano_obra)),
    regla("-"),
    fila("TOTAL GENERAL:", formatearMoneda(calcularTotalServicio(servicio.mano_obra, totalMateriales))),
    regla("="),
    centrar("Recibo interno sin validez fiscal", LINE_WIDTH),
    regla("="),
    ""
  );

  return lineas.join("\n");
}

/** `====` rule. */
function regla(caracter: string): string {
  return caracter.repeat(LINE_WIDTH);
}

/** `--- SECTION ---` banner. */
function seccion(titulo: string): string {
  const texto = ` ${titulo} `;
  const lado = Math.max(0, Math.floor((LINE_WIDTH - texto.length) / 2));

  return `${"-".repeat(lado)}${texto}${"-".repeat(Math.max(0, LINE_WIDTH - lado - texto.length))}`;
}

/** `Label:   value`, with the value left aligned on a fixed column. */
function fila(etiqueta: string, valor: string): string {
  return `${`${etiqueta}`.padEnd(LABEL_WIDTH)}${valor}`;
}

/** Full display name composed from the atomic first/last name fields. */
function nombreCompleto(cliente: ClienteRow): string {
  return [cliente.nombres, cliente.apellidos].filter(Boolean).join(" ").trim();
}

/** Column titles of the consumption table. */
function encabezadoConsumos(): string {
  return (
    `${"#".padEnd(4)}` +
    `${"REPUESTO".padEnd(30)}` +
    `${"CANT".padStart(8)}` +
    `${"P. UNIT".padStart(12)}` +
    `${"SUBTOTAL".padStart(10)}`
  );
}

/** One consumption line of the table. */
function filaConsumo(indice: number, consumo: ConsumoConRepuesto): string {
  const nombre = consumo.repuesto_nombre.length === 0 ? "(sin nombre)" : consumo.repuesto_nombre;
  // Long part names are truncated rather than wrapped: a wrapped row breaks the
  // column alignment, and the full detail is available through the API.
  const nombreRecortado = nombre.length > 28 ? `${nombre.slice(0, 27)}~` : nombre;
  const subtotal = redondearMoneda(consumo.cantidad * consumo.precio_unitario);

  return (
    `${String(indice).padEnd(4)}` +
    `${nombreRecortado.padEnd(30)}` +
    `${alinearDerecha(cantidadLegible(consumo.cantidad), 8)}` +
    `${alinearDerecha(formatearMoneda(consumo.precio_unitario), 12)}` +
    `${alinearDerecha(formatearMoneda(subtotal), 10)}`
  );
}

/** Right aligns `texto` inside `ancho`, truncating if it does not fit. */
function alinearDerecha(texto: string, ancho: number): string {
  const recortado = texto.length > ancho ? texto.slice(texto.length - ancho) : texto;

  return recortado.padStart(ancho);
}

/** Quantities can be fractional (litres of oil), so up to 2 decimals. */
function cantidadLegible(cantidad: number): string {
  return Number.isInteger(cantidad)
    ? String(cantidad)
    : redondearMoneda(cantidad).toFixed(2);
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

/**
 * `1.234,56` - Spanish grouping (dot) and decimal (comma) separator.
 *
 * Hand rolled instead of `Intl.NumberFormat` so the output is byte-for-byte
 * identical on every runtime and locale configuration: a receipt is a printed
 * artefact, and its format must not depend on the edge region's ICU data.
 */
function formatearMoneda(valor: number): string {
  const seguro = Number.isFinite(valor) ? valor : 0;
  const negativo = seguro < 0;
  const [entero, decimal] = Math.abs(redondearMoneda(seguro)).toFixed(2).split(".");
  const agrupado = entero.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

  return `${negativo ? "-" : ""}${agrupado},${decimal}`;
}

/**
 * `dd/mm/yyyy` from a `YYYY-MM-DD` date or an ISO timestamp.
 *
 * The date part is taken as TEXT rather than parsed into a `Date`, because a
 * bare `YYYY-MM-DD` parsed by `new Date()` is interpreted as UTC midnight and
 * rendered one day earlier in any negative UTC offset.
 */
function formatearFecha(valor: string | null): string {
  if (typeof valor !== "string" || valor.trim().length === 0) {
    return "-";
  }

  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor.trim());

  if (coincidencia === null) {
    return valor;
  }

  return `${coincidencia[3]}/${coincidencia[2]}/${coincidencia[1]}`;
}

/** `dd/mm/yyyy HH:mm` from a `Date`. */
function formatearFechaHora(fecha: Date): string {
  const dia = String(fecha.getDate()).padStart(2, "0");
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const anio = String(fecha.getFullYear());
  const hora = String(fecha.getHours()).padStart(2, "0");
  const minuto = String(fecha.getMinutes()).padStart(2, "0");

  return `${dia}/${mes}/${anio} ${hora}:${minuto}`;
}

/** Centres `texto` inside `ancho`. */
function centrar(texto: string, ancho: number): string {
  const relleno = Math.max(0, ancho - texto.length);
  const izquierda = Math.floor(relleno / 2);

  return `${" ".repeat(izquierda)}${texto}${" ".repeat(relleno - izquierda)}`;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

/**
 * Reads a positive integer id out of the request body.
 *
 * A numeric string is accepted because a JSON client that serialises a form
 * field sends `"12"`, not `12`. Everything else - including `12.5` and
 * `"12abc"` - is a 400 rather than a silent `NaN` reaching the database.
 */
function parseId(valor: unknown, rechazo: string): number {
  const candidato = normalizarNumero(valor);

  if (typeof candidato !== "number" || !Number.isSafeInteger(candidato) || candidato <= 0) {
    throw HttpError.badRequest("Datos inválidos", [rechazo]);
  }

  return candidato;
}

/** Coerces a numeric string; leaves every other value untouched. */
function normalizarNumero(valor: unknown): unknown {
  if (typeof valor === "string" && valor.trim().length > 0) {
    return Number(valor);
  }

  return valor;
}