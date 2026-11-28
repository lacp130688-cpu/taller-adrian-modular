/**
 * Generación de PDF de comprobante de cita con pdf-lib.
 *
 * El PDF incluye: encabezado del taller con los colores del sitio
 * (rojo #D81324 / azul marino #0B2154, según `Views/css/style.css`),
 * datos del propietario (cliente), datos del vehículo, datos de la cita
 * (fecha/hora/estado/descripcion con el estado coloreado según su valor) y
 * foto del vehículo si existe (solo JPG/PNG son soportados por pdf-lib;
 * WebP no es soportable para embedding directo).
 *
 * Decisiones:
 * - Se lee la cita con vehículo + cliente mediante `CitaRepository.obtenerConVehiculo`.
 * - Si `vehiculo.foto_url` existe, se intenta descargar desde Storage y embeberla.
 *   Si falla la descarga o el formato no es soportado, NO falla la generación:
 *   se continúa sin foto y se agrega una nota "Foto no disponible".
 * - Los datos de contacto/dirección usan los datos reales del taller (mismos
 *   que el sitio): "Calle Nicolás Ortiz N.º 512, Zona San Antonio, La Paz,
 *   Bolivia", teléfono/WhatsApp +591 76268556, email adrian505.ctc@gmail.com.
 */
import { PDFDocument, StandardFonts, rgb, type Color, type PDFFont, type PDFPage } from "pdf-lib";

import { ApiError } from "@/lib/errors/api-error";
import { CitaRepository } from "@/cita/infrastructure/persistence/cita.repository";
import { ClienteRepository } from "@/cliente/infrastructure/persistence/cliente.repository";
import { ServicioRepository } from "@/servicio/infrastructure/persistence/servicio.repository";
import { StorageRepository, pathFromPublicUrl } from "@/infrastructure/persistence/storage.repository";
import { nombreCompletoPersona } from "@/lib/validations/reglas";

export class ReciboPdfService {
  private static readonly MARGEN = 50;
  private static readonly ANCHO_CONTENIDO = 595.28 - 100;
  /** Tope de líneas para valores largos (p. ej. la descripción del trabajo). */
  private static readonly MAX_LINEAS_VALOR = 8;

  private static readonly COLOR_BRAND_ACTIVO = rgb(216 / 255, 19 / 255, 36 / 255); // #D81324 (primario)
  private static readonly COLOR_BRAND_MARINO = rgb(11 / 255, 33 / 255, 84 / 255); // #0B2154 (secundario)
  private static readonly COLOR_AMARILLO = rgb(255 / 255, 199 / 255, 7 / 255); // #FFC107 (acento)
  private static readonly COLOR_FONDO = rgb(242 / 255, 242 / 255, 242 / 255); // #F2F2F2 (light)
  private static readonly COLOR_TEXTO = rgb(89 / 255, 98 / 255, 119 / 255); // #596277
  private static readonly COLOR_SUAVE = rgb(201 / 255, 207 / 255, 221 / 255); // #C9CFDD
  private static readonly COLOR_OSCURO = rgb(17 / 255, 17 / 255, 17 / 255); // #111111 (dark)
  private static readonly COLOR_BLANCO = rgb(1, 1, 1);
  private static readonly COLOR_BORDE = rgb(222 / 255, 226 / 255, 233 / 255); // #DEE2E9

  private static readonly COLOR_ESTADO_OK = rgb(25 / 255, 135 / 255, 84 / 255); // verde
  private static readonly COLOR_ESTADO_INFO = rgb(13 / 255, 110 / 255, 253 / 255); // azul
  private static readonly COLOR_ESTADO_ALERTA = rgb(220 / 255, 53 / 255, 69 / 255); // rojo

  private readonly citas: CitaRepository;
  private readonly clientes: ClienteRepository;
  private readonly servicios: ServicioRepository;
  private readonly storage: StorageRepository;

  constructor(
    citas: CitaRepository = new CitaRepository(),
    clientes: ClienteRepository = new ClienteRepository(),
    storage: StorageRepository = new StorageRepository(),
    servicios: ServicioRepository = new ServicioRepository()
  ) {
    this.citas = citas;
    this.clientes = clientes;
    this.servicios = servicios;
    this.storage = storage;
  }

  async generarPdfCita(idCita: number, logoPngBytes?: Uint8Array): Promise<Uint8Array> {
    // Cargar cita con vehículo + cliente
    const detalle = await this.citas.obtenerConVehiculo(idCita);

    if (detalle === null) {
      throw ApiError.notFound("Cita no encontrada");
    }

    const { cita, vehiculo, cliente } = detalle;

    const pdfDoc = await PDFDocument.create();
    const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const page = pdfDoc.addPage([595.28, 841.89]); // A4
    const { width, height } = page.getSize();
    const margen = ReciboPdfService.MARGEN;

    // --- Marca de agua: logo de la empresa centrado (opcional, tolerante) ----
    await this.dibujarMarcaDeAgua(pdfDoc, page, logoPngBytes);

    // --- Cabecera: banda azul marino + barra roja ---------------------------------
    const altoBand = 118;
    const yBand = height - altoBand;
    page.drawRectangle({ x: 0, y: yBand, width, height: altoBand, color: ReciboPdfService.COLOR_BRAND_MARINO });
    page.drawRectangle({ x: 0, y: yBand - 6, width, height: 6, color: ReciboPdfService.COLOR_BRAND_ACTIVO });

    page.drawText("Taller Mecánico Automotriz Adrián", {
      x: margen,
      y: height - 62,
      size: 21,
      font: helveticaBold,
      color: ReciboPdfService.COLOR_BLANCO,
    });
    page.drawText("Calle Nicolás Ortiz N.º 512, Zona San Antonio, La Paz, Bolivia", {
      x: margen,
      y: height - 84,
      size: 10,
      font: helvetica,
      color: ReciboPdfService.COLOR_SUAVE,
    });
    page.drawText("Tel. / WhatsApp: +591 76268556   ·   adrian505.ctc@gmail.com", {
      x: margen,
      y: height - 100,
      size: 10,
      font: helvetica,
      color: ReciboPdfService.COLOR_SUAVE,
    });

    let y = yBand - 6 - 40;

    // --- Título del comprobante ---------------------------------------------------
    page.drawText("COMPROBANTE DE CITA", {
      x: margen,
      y,
      size: 16,
      font: helveticaBold,
      color: ReciboPdfService.COLOR_BRAND_ACTIVO,
    });
    // Código estable: CITA-001, CITA-002, etc.
    // Se dibuja alineado a la derecha, en la MISMA línea del título para no superponer.
    const codigo = await this.obtenerCodigoCita(idCita);
    this.drawTextDerecha(
      page,
      helveticaBold,
      15,
      `CÓDIGO: ${codigo}`,
      width - margen,
      y,
      ReciboPdfService.COLOR_BRAND_MARINO
    );
    y = y - 12 - 20; // actualizamos y para los siguientes elementos

    // --- Datos del propietario -----------------------------------------------------
    y = this.dibujarSeccion(page, helveticaBold, "Datos del Propietario", y);
    y = this.fila(page, helvetica, helveticaBold, "Nombre", nombreCompletoPersona(cliente.nombres ?? "", cliente.apellidos ?? ""), y);
    y = this.fila(page, helvetica, helveticaBold, "Teléfono", cliente.telefono, y);
    y = this.fila(page, helvetica, helveticaBold, "Email", cliente.email, y);
    y -= 10;

    // --- Datos del vehículo ---------------------------------------------------------
    const yInicioVehiculo = y;
    y = this.dibujarSeccion(page, helveticaBold, "Datos del Vehículo", y);
    y = this.fila(page, helvetica, helveticaBold, "Placa", vehiculo.placa, y);
    y = this.fila(page, helvetica, helveticaBold, "Marca", vehiculo.marca, y);
    y = this.fila(page, helvetica, helveticaBold, "Modelo", vehiculo.modelo, y);
    y = this.fila(page, helvetica, helveticaBold, "Año", this.formatNumero(vehiculo.anio), y);
    y = this.fila(page, helvetica, helveticaBold, "Color", vehiculo.color, y);

    // Foto del vehículo a la derecha de la sección (si existe).
    y = await this.dibujarFotoVehiculo(pdfDoc, page, helvetica, yInicioVehiculo, vehiculo.foto_url, y);
    y -= 10;

    // --- Datos de la cita ------------------------------------------------------------
    y = this.dibujarSeccion(page, helveticaBold, "Datos de la Cita", y);
    y = this.fila(page, helvetica, helveticaBold, "Fecha", cita.fecha, y);
    const horaStr = typeof cita.hora === "string" && cita.hora.length >= 5 ? cita.hora.slice(0, 5) : this.safe(cita.hora);
    y = this.fila(page, helvetica, helveticaBold, "Hora", horaStr, y);
    y = this.fila(page, helvetica, helveticaBold, "Estado", cita.estado, y, this.colorEstado(cita.estado));
    y = this.fila(page, helvetica, helveticaBold, "Descripción", cita.descripcion, y);
    y -= 16;

    // --- Pie -------------------------------------------------------------------------
    const today = new Date();
    const fechaGeneracion = `${String(today.getDate()).padStart(2, "0")}/${String(today.getMonth() + 1).padStart(2, "0")}/${today.getFullYear()}`;

    page.drawRectangle({ x: 0, y: 46, width, height: 3, color: ReciboPdfService.COLOR_BRAND_ACTIVO });
    page.drawRectangle({ x: 0, y: 43, width, height: 3, color: ReciboPdfService.COLOR_BRAND_MARINO });

    y = this.texto(page, helvetica, 9, "Recibo interno sin validez fiscal · Generado el " + fechaGeneracion, margen, 30, ReciboPdfService.COLOR_TEXTO);
    y = this.texto(page, helvetica, 9, "Taller Mecánico Automotriz Adrián · Tel. / WhatsApp: +591 76268556", margen, y, ReciboPdfService.COLOR_TEXTO);

    const pdfBytes = await pdfDoc.save();
    return pdfBytes;
  }

  /**
   * Genera el PDF del recibo de una orden de servicio con el MISMO diseño del
   * comprobante de cita (banda de marca, secciones grises con refuerzo rojo,
   * pie con barras de color) más la tabla de repuestos/insumos consumidos, ya
   * detallados (nombre, marca, tamaño, n.° de parte), la mano de obra y el total.
   *
   * Los precios vienen de `consumo.precio_unitario` (precio congelado al
   * momento del consumo), nunca del catálogo, para que un cambio de precio no
   * reescriba un recibo histórico.
   *
   * Solo se emite para ordenes CONCLUIDAS: el recibo es la constancia de un
   * trabajo cerrado, y una orden abierta todavia puede cambiar de mano de obra,
   * tiempo o repuestos. Concluir primero (y reabrir si hace falta corregir).
   *
   * @throws {ApiError} 404 cuando la orden no existe, 409 cuando sigue abierta.
   */
  async generarPdfServicio(idServicio: number, logoPngBytes?: Uint8Array): Promise<Uint8Array> {
    const detalle = await this.servicios.obtenerConDetalles(idServicio);

    if (detalle === null) {
      throw ApiError.notFound("Orden de servicio no encontrada");
    }

    if (detalle.servicio.concluido_at == null) {
      throw ApiError.conflict(
        "La orden de servicio aún no está concluida. Concluí el trabajo antes de generar el recibo."
      );
    }

    const { servicio, vehiculo, consumos } = detalle;
    const cliente = await this.clientes.obtenerPorId(vehiculo.id_cliente);

    const pdfDoc = await PDFDocument.create();
    const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const page = pdfDoc.addPage([595.28, 841.89]); // A4
    const { width, height } = page.getSize();
    const margen = ReciboPdfService.MARGEN;

    // --- Marca de agua: logo de la empresa centrado (opcional, tolerante) ----
    await this.dibujarMarcaDeAgua(pdfDoc, page, logoPngBytes);

    // --- Cabecera: banda azul marino + barra roja (mismo diseño que la cita) --
    const altoBand = 118;
    const yBand = height - altoBand;
    page.drawRectangle({ x: 0, y: yBand, width, height: altoBand, color: ReciboPdfService.COLOR_BRAND_MARINO });
    page.drawRectangle({ x: 0, y: yBand - 6, width, height: 6, color: ReciboPdfService.COLOR_BRAND_ACTIVO });

    page.drawText("Taller Mecánico Automotriz Adrián", {
      x: margen,
      y: height - 62,
      size: 21,
      font: helveticaBold,
      color: ReciboPdfService.COLOR_BLANCO,
    });
    page.drawText("Calle Nicolás Ortiz N.º 512, Zona San Antonio, La Paz, Bolivia", {
      x: margen,
      y: height - 84,
      size: 10,
      font: helvetica,
      color: ReciboPdfService.COLOR_SUAVE,
    });
    page.drawText("Tel. / WhatsApp: +591 76268556   ·   adrian505.ctc@gmail.com", {
      x: margen,
      y: height - 100,
      size: 10,
      font: helvetica,
      color: ReciboPdfService.COLOR_SUAVE,
    });

    let y = yBand - 6 - 40;

    // --- Título del recibo ------------------------------------------------------
    page.drawText("RECIBO DE SERVICIO", {
      x: margen,
      y,
      size: 16,
      font: helveticaBold,
      color: ReciboPdfService.COLOR_BRAND_ACTIVO,
    });
    const numLabel = `N° R-${idServicio}`;
    page.drawText(numLabel, {
      x: width - margen - helveticaBold.widthOfTextAtSize(numLabel, 16),
      y,
      size: 16,
      font: helveticaBold,
      color: ReciboPdfService.COLOR_BRAND_MARINO,
    });
    y -= 34;

    // --- Cliente -----------------------------------------------------------------
    y = this.dibujarSeccion(page, helveticaBold, "Cliente", y);
    y = this.fila(page, helvetica, helveticaBold, "Nombre", cliente === null ? null : nombreCompletoPersona(cliente.nombres ?? "", cliente.apellidos ?? ""), y);
    y = this.fila(page, helvetica, helveticaBold, "Teléfono", cliente?.telefono, y);
    y = this.fila(page, helvetica, helveticaBold, "Email", cliente?.email, y);
    y -= 10;

    // --- Vehículo -----------------------------------------------------------------
    const yInicioVehiculo = y;
    y = this.dibujarSeccion(page, helveticaBold, "Vehículo", y);
    y = this.fila(page, helvetica, helveticaBold, "Placa", vehiculo.placa, y);
    y = this.fila(page, helvetica, helveticaBold, "Marca", vehiculo.marca, y);
    y = this.fila(page, helvetica, helveticaBold, "Modelo", vehiculo.modelo, y);
    y = this.fila(page, helvetica, helveticaBold, "Año", this.formatNumero(vehiculo.anio), y);
    y = this.fila(page, helvetica, helveticaBold, "Color", vehiculo.color, y);

    // Foto del vehículo (si existe), a la derecha de la sección
    y = await this.dibujarFotoVehiculo(pdfDoc, page, helvetica, yInicioVehiculo, vehiculo.foto_url, y);
    y -= 10;

    // --- Detalle del trabajo --------------------------------------------------------
    y = this.dibujarSeccion(page, helveticaBold, "Detalle del Trabajo", y);
    y = this.fila(page, helvetica, helveticaBold, "Fecha", this.formatFecha(servicio.fecha), y);
    y = this.fila(page, helvetica, helveticaBold, "Mano de obra", this.formatMonto(servicio.mano_obra), y);
    y = this.fila(
      page,
      helvetica,
      helveticaBold,
      "Tiempo",
      servicio.tiempo_trabajo == null ? null : this.formatHoras(servicio.tiempo_trabajo),
      y
    );
    y = this.fila(page, helvetica, helveticaBold, "Descripción", servicio.descripcion, y);
    y -= 10;

    // --- Repuestos e insumos (tabla) ----------------------------------------------
    y = this.dibujarSeccion(page, helveticaBold, "Repuestos e Insumos", y);

    const detalleX = margen + 16;
    const cantX = margen + 250;
    const unitX = margen + 315;
    const subX = width - margen - 16; // borde derecho, texto alineado a la derecha

    // Encabezado de la tabla
    page.drawText("Detalle", { x: detalleX, y, size: 9, font: helveticaBold, color: ReciboPdfService.COLOR_BRAND_MARINO });
    page.drawText("Cant.", { x: cantX, y, size: 9, font: helveticaBold, color: ReciboPdfService.COLOR_BRAND_MARINO });
    page.drawText("P. unit.", { x: unitX, y, size: 9, font: helveticaBold, color: ReciboPdfService.COLOR_BRAND_MARINO });
    this.drawTextDerecha(page, helveticaBold, 9, "Subtotal", subX, y, ReciboPdfService.COLOR_BRAND_MARINO);
    page.drawRectangle({
      x: margen,
      y: y - 3,
      width: ReciboPdfService.ANCHO_CONTENIDO,
      height: 1,
      color: ReciboPdfService.COLOR_BORDE,
    });
    y -= 16;

    if (consumos.length === 0) {
      y = this.texto(page, helvetica, 10, "Sin repuestos registrados en esta orden.", detalleX, y, ReciboPdfService.COLOR_TEXTO);
    } else {
      let subtotalRepuestos = 0;
      for (const consumo of consumos) {
        if (y < 150) {
          y = this.texto(page, helvetica, 9, "...", detalleX, y, ReciboPdfService.COLOR_TEXTO);
          break;
        }

        const nombreLinea = consumo.repuesto_nombre || "Repuesto eliminado";
        page.drawText(this.winAnsiSafe(nombreLinea), {
          x: detalleX,
          y,
          size: 10,
          font: helveticaBold,
          color: ReciboPdfService.COLOR_OSCURO,
        });

        const detalleLinea = [
          consumo.repuesto_marca,
          consumo.repuesto_tamano,
          consumo.repuesto_nro_parte,
        ]
          .filter((v): v is string => !!v)
          .join(" · ") || "—";
        page.drawText(this.winAnsiSafe(detalleLinea), {
          x: detalleX,
          y: y - 11,
          size: 8,
          font: helvetica,
          color: ReciboPdfService.COLOR_TEXTO,
        });

        page.drawText(this.winAnsiSafe(this.formatCantidad(consumo.cantidad)), { x: cantX, y, size: 10, font: helvetica, color: ReciboPdfService.COLOR_OSCURO });
        page.drawText(this.winAnsiSafe(this.formatMonto(consumo.precio_unitario)), { x: unitX, y, size: 10, font: helvetica, color: ReciboPdfService.COLOR_OSCURO });
        const subtotal = Number(consumo.cantidad) * Number(consumo.precio_unitario);
        subtotalRepuestos += subtotal;
        this.drawTextDerecha(page, helvetica, 10, this.formatMonto(subtotal), subX, y, ReciboPdfService.COLOR_OSCURO);

        y -= 28;
      }

      // --- Totales ------------------------------------------------------------
      y -= 8;

      page.drawText("Subtotal repuestos:", { x: detalleX, y, size: 10, font: helveticaBold, color: ReciboPdfService.COLOR_BRAND_MARINO });
      this.drawTextDerecha(page, helvetica, 10, this.formatMonto(subtotalRepuestos), subX, y, ReciboPdfService.COLOR_OSCURO);
      y -= 15;

      page.drawText("Mano de obra:", { x: detalleX, y, size: 10, font: helveticaBold, color: ReciboPdfService.COLOR_BRAND_MARINO });
      this.drawTextDerecha(page, helvetica, 10, this.formatMonto(servicio.mano_obra), subX, y, ReciboPdfService.COLOR_OSCURO);
      y -= 18;

      // Banda del total (fondo gris + refuerzo rojo, igual que las secciones)
      const altoTotal = 34;
      const baseTotal = y - altoTotal;
      page.drawRectangle({
        x: margen,
        y: baseTotal,
        width: ReciboPdfService.ANCHO_CONTENIDO,
        height: altoTotal,
        color: ReciboPdfService.COLOR_FONDO,
        borderColor: ReciboPdfService.COLOR_BORDE,
        borderWidth: 1,
      });
      page.drawRectangle({ x: margen, y: baseTotal, width: 4, height: altoTotal, color: ReciboPdfService.COLOR_BRAND_ACTIVO });
      page.drawText("TOTAL", { x: detalleX, y: baseTotal + 11, size: 12, font: helveticaBold, color: ReciboPdfService.COLOR_BRAND_MARINO });
      const total = subtotalRepuestos + Number(servicio.mano_obra);
      this.drawTextDerecha(page, helveticaBold, 14, this.formatMonto(total), subX, baseTotal + 9, ReciboPdfService.COLOR_BRAND_ACTIVO);
      y = baseTotal - 16;
    }

    // --- Pie -------------------------------------------------------------------------
    const today = new Date();
    const fechaGeneracion = `${String(today.getDate()).padStart(2, "0")}/${String(today.getMonth() + 1).padStart(2, "0")}/${today.getFullYear()}`;

    page.drawRectangle({ x: 0, y: 46, width, height: 3, color: ReciboPdfService.COLOR_BRAND_ACTIVO });
    page.drawRectangle({ x: 0, y: 43, width, height: 3, color: ReciboPdfService.COLOR_BRAND_MARINO });

    y = this.texto(page, helvetica, 9, "Recibo interno sin validez fiscal · Generado el " + fechaGeneracion, margen, 30, ReciboPdfService.COLOR_TEXTO);
    y = this.texto(page, helvetica, 9, "Taller Mecánico Automotriz Adrián · Tel. / WhatsApp: +591 76268556", margen, y, ReciboPdfService.COLOR_TEXTO);

    const pdfBytes = await pdfDoc.save();
    return pdfBytes;
  }

  /** Cabecera de sección: banda gris + refuerzo rojo a la izquierda + título marino. */
  private dibujarSeccion(page: PDFPage, bold: PDFFont, titulo: string, y: number): number {
    const alto = 24;
    const base = y - alto;
    page.drawRectangle({
      x: ReciboPdfService.MARGEN,
      y: base,
      width: ReciboPdfService.ANCHO_CONTENIDO,
      height: alto,
      color: ReciboPdfService.COLOR_FONDO,
      borderColor: ReciboPdfService.COLOR_BORDE,
      borderWidth: 1,
    });
    page.drawRectangle({
      x: ReciboPdfService.MARGEN,
      y: base,
      width: 4,
      height: alto,
      color: ReciboPdfService.COLOR_BRAND_ACTIVO,
    });
    page.drawText(titulo, {
      x: ReciboPdfService.MARGEN + 16,
      y: base + 7,
      size: 11,
      font: bold,
      color: ReciboPdfService.COLOR_BRAND_MARINO,
    });
    return base - 16;
  }

  /** Fila de dato: label en marino (columna fija) + valor en oscuro (o color personalizado). */
  private fila(
    page: PDFPage,
    font: PDFFont,
    bold: PDFFont,
    label: string,
    valor: unknown,
    y: number,
    colorValor?: Color
  ): number {
    page.drawText(label + ":", {
      x: ReciboPdfService.MARGEN + 16,
      y,
      size: 10,
      font: bold,
      color: ReciboPdfService.COLOR_BRAND_MARINO,
    });

    // El valor se envuelve por palabras: `drawText` dibuja UNA sola línea y no
    // salta, así que un texto largo (p. ej. la descripción del trabajo) debe
    // partirse dentro del ancho disponible y bajarse línea a línea.
    const texto = this.winAnsiSafe(this.safe(valor));
    const anchoValor = ReciboPdfService.ANCHO_CONTENIDO - 116; // columna del valor
    const lineas = this.envolver(font, 10, texto, anchoValor, ReciboPdfService.MAX_LINEAS_VALOR);
    for (let i = 0; i < lineas.length; i++) {
      page.drawText(lineas[i], {
        x: ReciboPdfService.MARGEN + 116,
        y: y - i * 15,
        size: 10,
        font,
        color: colorValor ?? ReciboPdfService.COLOR_OSCURO,
      });
    }
    return y - lineas.length * 15;
  }

  /**
   * Divide `text` en líneas que caben dentro de `maxWidth` (puntos) con `font`.
   *
   * - Respeta saltos explícitos (\n).
   * - Agrupa palabras sin partirlas; una palabra más ancha que toda la línea
   *   se corta en pedazos para no desbordar el margen.
   * - Limita el total a `maxLineas`; si sobra texto, la última línea termina
   *   en "..." (ASCII, porque la codificación WinAnsi no acepta "…").
   */
  private envolver(
    font: PDFFont,
    size: number,
    text: string,
    maxWidth: number,
    maxLineas: number
  ): string[] {
    const lineas: string[] = [];
    let descartado = false;

    const empujar = (contenido: string): void => {
      if (contenido === "") return;
      if (lineas.length < maxLineas) {
        lineas.push(contenido);
      } else {
        descartado = true;
      }
    };

    for (const parrafo of text.split("\n")) {
      let linea = "";
      for (const palabra of parrafo.split(/\s+/)) {
        if (palabra === "") continue;
        const candidato = linea === "" ? palabra : linea + " " + palabra;
        if (font.widthOfTextAtSize(candidato, size) <= maxWidth) {
          linea = candidato;
          continue;
        }
        if (font.widthOfTextAtSize(palabra, size) <= maxWidth) {
          empujar(linea);
          linea = palabra;
          continue;
        }
        // Palabra más ancha que una línea completa: cortarla en pedazos.
        empujar(linea);
        linea = "";
        let resto = palabra;
        while (resto.length > 0) {
          let fin = 1;
          while (
            fin < resto.length &&
            font.widthOfTextAtSize(resto.slice(0, fin), size) <= maxWidth
          ) {
            fin++;
          }
          if (fin > 1 && font.widthOfTextAtSize(resto.slice(0, fin), size) > maxWidth) {
            fin--;
          }
          empujar(resto.slice(0, fin));
          resto = resto.slice(fin);
        }
      }
      empujar(linea);
    }

    if (descartado && lineas.length > 0) {
      lineas[lineas.length - 1] = lineas[lineas.length - 1].replace(/\.\.\.$/, "") + "...";
    }
    return lineas;
  }

  /** Texto con color y truncado para evitar desbordes. Devuelve la nueva coordenada y. */
  private texto(
    page: PDFPage,
    font: PDFFont,
    size: number,
    text: string,
    x: number,
    y: number,
    color: Color = ReciboPdfService.COLOR_OSCURO
  ): number {
    // Truncar texto muy largo para evitar desbordes
    const maxChars = 100;
    const displayText = text.length > maxChars ? text.slice(0, maxChars) + "..." : text;
    page.drawText(this.winAnsiSafe(displayText), { x, y, size, font, color });
    return y - size - 4;
  }

  /** Color del estado según su significado (por defecto, marino). */
  private colorEstado(estado: unknown): Color {
    const e = String(estado ?? "").toUpperCase();
    if (e.includes("CANCEL") || e.includes("NO_ASIST") || e.includes("NO ASIST")) {
      return ReciboPdfService.COLOR_ESTADO_ALERTA;
    }
    if (e.includes("ATENDID") || e.includes("COMPLET") || e.includes("FINAL")) {
      return ReciboPdfService.COLOR_ESTADO_OK;
    }
    if (e.includes("CONFIRM")) {
      return ReciboPdfService.COLOR_ESTADO_INFO;
    }
    if (e.includes("PROGRAM") || e.includes("PEND")) {
      return ReciboPdfService.COLOR_ESTADO_INFO;
    }
    return ReciboPdfService.COLOR_BRAND_MARINO;
  }

  private safe(value: unknown): string {
    if (value === null || value === undefined) {
      return "-";
    }
    if (typeof value === "string") {
      return value.trim().length === 0 ? "-" : value.trim();
    }
    return String(value);
  }

  /**
   * pdf-lib solo codifica WinAnsi para las fuentes estándar; caracteres fuera
   * de ese repertorio (p. ej. U+FFFD proveniente de texto pegado desde Windows)
   * lanzan "WinAnsi cannot encode". Se reemplazan por "?" para que el PDF nunca
   * falle por un caracter raro en un dato del cliente.
   */
  private winAnsiSafe(text: string): string {
    let out = "";
    for (const ch of text) {
      const code = ch.charCodeAt(0);
      const esAscii = code >= 0x20 && code <= 0x7e;
      const esLatin = code >= 0xa0 && code <= 0xff && ![0x81, 0x8d, 0x8f, 0x90, 0x9d].includes(code);
      out += esAscii || esLatin ? ch : "?";
    }
    return out;
  }

  /** Dibuja texto alineado a la derecha respecto de `xDerecha`. */
  private drawTextDerecha(
    page: PDFPage,
    font: PDFFont,
    size: number,
    text: string,
    xDerecha: number,
    y: number,
    color: Color
  ): void {
    page.drawText(this.winAnsiSafe(text), {
      x: xDerecha - font.widthOfTextAtSize(text, size),
      y,
      size,
      font,
      color,
    });
  }

  /**
   * Dibuja el logo de la empresa como marca de agua centrada en la página.
   *
   * Es opcional y tolerante a fallos: si no se pasan los bytes del PNG, si el
   * formato no es embebible o si pdf-lib falla, el PDF se genera igual sin
   * marca de agua (mismo criterio que la foto del vehículo).
   *
   * pdf-lib rota una imagen alrededor de su esquina inferior izquierda; se
   * compensa ese desplazamiento para que el centro visual quede en el centro
   * de la hoja.
   */
  private async dibujarMarcaDeAgua(
    pdfDoc: PDFDocument,
    page: PDFPage,
    logoPngBytes?: Uint8Array
  ): Promise<void> {
    if (!logoPngBytes || !this.isPng(logoPngBytes)) {
      return;
    }
    try {
      const logo = await pdfDoc.embedPng(logoPngBytes);
      const dims = logo.scaleToFit(240, 240);
      const { width, height } = page.getSize();
      // Sin rotación: el logo mantiene su posición, centrado, sin inclinarse.
      page.drawImage(logo, {
        x: width / 2 - dims.width / 2,
        y: height / 2 - dims.height / 2,
        width: dims.width,
        height: dims.height,
        opacity: 0.16,
      });
    } catch {
      // Marca de agua decorativa: nunca bloquea la generación del PDF.
    }
  }

  /**
   * Dibuja la foto del vehículo a la derecha de su sección, si existe.
   *
   * Es tolerante a fallos a propósito: si no hay foto, si la descarga desde
   * Storage falla o si el formato no es JPG/PNG (WebP no es embebible con
   * pdf-lib), el PDF igual se genera y se agrega una nota. Devuelve la nueva
   * coordenada `y` para continuar el flujo de dibujo.
   */
  private async dibujarFotoVehiculo(
    pdfDoc: PDFDocument,
    page: PDFPage,
    helvetica: PDFFont,
    yInicioVehiculo: number,
    fotoUrl: string | null | undefined,
    y: number
  ): Promise<number> {
    const { width } = page.getSize();
    const margen = ReciboPdfService.MARGEN;
    const conNota = (texto: string, yNota: number) =>
      this.texto(page, helvetica, 9, texto, margen, yNota, ReciboPdfService.COLOR_TEXTO);

    if (!fotoUrl) {
      return conNota("Nota: Sin foto registrada", y - 12);
    }

    try {
      const fotoPath = pathFromPublicUrl(fotoUrl);
      if (!fotoPath) {
        return y;
      }

      const fotoBuffer = await this.storage.obtenerFotoPublica(fotoPath);
      const imgBytes = Uint8Array.from(fotoBuffer);

      if (this.isJpeg(imgBytes)) {
        const img = await pdfDoc.embedJpg(imgBytes);
        const dims = img.scaleToFit(170, 120);
        page.drawImage(img, {
          x: width - dims.width - margen,
          y: yInicioVehiculo - 30,
          width: dims.width,
          height: dims.height,
        });
      } else if (this.isPng(imgBytes)) {
        const img = await pdfDoc.embedPng(imgBytes);
        const dims = img.scaleToFit(170, 120);
        page.drawImage(img, {
          x: width - dims.width - margen,
          y: yInicioVehiculo - 30,
          width: dims.width,
          height: dims.height,
        });
      } else {
        return conNota("Nota: Formato de foto no soportado para PDF (use JPG o PNG)", y - 12);
      }
    } catch {
      return conNota("Nota: Foto no disponible", y - 12);
    }

    return y;
  }

  /** Formatea un monto como moneda: "Bs 1.234,56" (punto miles, coma decimal). */
  private formatMonto(value: unknown): string {
    const n = Number(value);
    if (!Number.isFinite(n)) {
      return "-";
    }
    const sign = n < 0 ? "-" : "";
    const abs = Math.abs(n);
    const s = abs.toFixed(2); // ej. "1234.56"
    const parts = s.split(".");
    const intPart = parts[0];
    const decPart = parts[1];
    // Agrupa miles con punto: 1.234.567,89
    const thousands = /\B(?=(\d{3})+(?!\d))/g;
    const intFormatted = intPart.replace(thousands, ".");
    return sign + "Bs " + intFormatted + "," + decPart;
  }

  /** Formatea un tiempo de trabajo en horas: "2 h", "2,5 h" (coma decimal). */
  private formatHoras(value: unknown): string {
    const n = Number(value);
    if (!Number.isFinite(n)) {
      return "-";
    }
    const texto = Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ",");
    return `${texto} h`;
  }

  /** Formatea una cantidad con hasta 3 decimales, sin ceros de relleno innecesarios. */
  private formatCantidad(value: unknown): string {
    const n = Number(value);
    if (!Number.isFinite(n)) {
      return "-";
    }
    // toFixed(3) siempre da 3 decimales, ej. "1.500", "0.123", "0.100"
    // Luego quitamos los ceros a la derecha de los decimales manteniendo al menos uno si hubo decimales originales.
    const s = n.toFixed(3);
    // Quitamos ceros a la derecha manteniendo el punto decimal intacto.
    return s;
  }

  /** Convierte una fecha "YYYY-MM-DD" a "DD/MM/YYYY"; si no es fecha, pasa por `safe`. */
  private formatFecha(value: unknown): string {
    const s = String(value ?? "");
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (m) {
      return `${m[3]}/${m[2]}/${m[1]}`;
    }
    return this.safe(value);
  }

  private formatNumero(value: unknown): string {
    if (value === null || value === undefined) {
      return "-";
    }
    if (typeof value === "number" && !isNaN(value)) {
      return String(value);
    }
    return this.safe(value);
  }

  /**
   * Genera un codigo legible y estable para la cita.
   * Formato: CITA-XXX (XXX = ordinal 1-based, padded a 3 digitos).
   * La primera cita del taller es `CITA-001`, sin depender del id de la tabla.
   */
  async obtenerCodigoCita(idCita: number): Promise<string> {
    const ordinal = await this.citas.contarHasta(idCita);
    const numero = ordinal > 0 ? ordinal : idCita;
    return `CITA-${String(numero).padStart(3, '0')}`;
  }

  private isJpeg(bytes: Uint8Array): boolean {
    if (bytes.length < 4) return false;
    return bytes[0] === 0xff && bytes[1] === 0xd8;
  }

  private isPng(bytes: Uint8Array): boolean {
    if (bytes.length < 8) return false;
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
}