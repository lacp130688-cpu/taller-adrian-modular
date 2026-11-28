import { describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  PDFArray,
  PDFDocument,
  PDFRawStream,
  decodePDFRawStream,
} from "pdf-lib";

import { ApiError } from "@/lib/errors/api-error";
import { ReciboPdfService } from "@/infrastructure/helpers/pdf/recibo-pdf.service";
import type { CitaConVehiculo, CitaRepository } from "@/cita/infrastructure/persistence/cita.repository";
import type { ClienteRepository } from "@/cliente/infrastructure/persistence/cliente.repository";
import type { ServicioRepository } from "@/servicio/infrastructure/persistence/servicio.repository";
import type { StorageRepository } from "@/infrastructure/persistence/storage.repository";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Minimal, valid 1x1 transparent PNG (standard bytes). */
const PNG_1X1 = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00,
  0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00, 0x0a,
  0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00, 0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

/**
 * Extracts the visible text of a PDF by decoding its content streams.
 *
 * Standard-font text is written by pdf-lib as `<hex> Tj`, so the helper pulls
 * every hex string out of the decoded stream and reassembles it as latin1.
 */
async function pdfText(bytes: Uint8Array): Promise<string> {
  const doc = await PDFDocument.load(bytes);
  let raw = "";

  for (const page of doc.getPages()) {
    const contents = page.node.Contents();
    if (contents === undefined) continue;

    const refs = contents instanceof PDFArray ? contents.asArray() : [contents];
    for (const ref of refs) {
      const stream = doc.context.lookup(ref);
      if (stream instanceof PDFRawStream) {
        raw += new TextDecoder("latin1").decode(decodePDFRawStream(stream).decode());
      }
    }
  }

  // Pull the hex-encoded strings back into readable text.
  const hexRe = /<([0-9A-Fa-f\s]+)>/g;
  let out = "";
  let match: RegExpExecArray | null;
  while ((match = hexRe.exec(raw)) !== null) {
    const hex = match[1].replace(/\s+/g, "");
    if (hex.length % 2 !== 0) continue;
    for (let i = 0; i < hex.length; i += 2) {
      out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
    }
    out += "\n";
  }

  return out;
}

function citaDetalle(over: Record<string, unknown> = {}): CitaConVehiculo {
  return {
    cita: { id: 7, fecha: "2026-05-01", hora: "10:30:00", estado: "PROGRAMADA", descripcion: "Cambio de aceite" },
    vehiculo: { placa: "ABC123", marca: "Toyota", modelo: "Corolla", anio: 2015, color: "Rojo", foto_url: null, id_cliente: 1 },
    cliente: { nombres: "Ana", apellidos: "Pérez", telefono: "77777777", email: "ana@example.com" },
    ...over,
  } as unknown as CitaConVehiculo;
}

function makeCitas(over: Record<string, unknown> = {}) {
  return {
    obtenerConVehiculo: vi.fn().mockResolvedValue(citaDetalle()),
    contarHasta: vi.fn().mockResolvedValue(2),
    ...over,
  };
}
function makeClientes(over: Record<string, unknown> = {}) {
  return { obtenerPorId: vi.fn().mockResolvedValue({ nombres: "Ana", apellidos: "Pérez", telefono: "7", email: "a@x.com" }), ...over };
}
function makeStorage(over: Record<string, unknown> = {}) {
  return { obtenerFotoPublica: vi.fn().mockResolvedValue(Buffer.from(PNG_1X1)), ...over };
}
function makeServicios(over: Record<string, unknown> = {}) {
  return { obtenerConDetalles: vi.fn().mockResolvedValue(null), ...over };
}

function build(
  citas = makeCitas(),
  clientes = makeClientes(),
  storage = makeStorage(),
  servicios = makeServicios()
) {
  const service = new ReciboPdfService(
    citas as unknown as CitaRepository,
    clientes as unknown as ClienteRepository,
    storage as unknown as StorageRepository,
    servicios as unknown as ServicioRepository
  );
  return { service, citas, clientes, storage, servicios };
}

// ---------------------------------------------------------------------------

describe("ReciboPdfService.generarPdfCita", () => {
  it("produces a loadable one-page PDF with the receipt header and data", async () => {
    const { service } = build();

    const bytes = await service.generarPdfCita(7);

    // A PDF file always starts with this magic header.
    expect(String.fromCharCode(...Array.from(bytes.slice(0, 5)))).toBe("%PDF-");
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);

    const text = await pdfText(bytes);
    expect(text).toContain("COMPROBANTE DE CITA");
    expect(text).toContain("Taller");
    expect(text).toContain("Ana");
    expect(text).toContain("ABC123");
    expect(text).toContain("CITA-002");
  });

  it("throws 404 when the appointment does not exist", async () => {
    const { service, citas } = build();
    citas.obtenerConVehiculo.mockResolvedValue(null);

    const error = await (async () => {
      try {
        await service.generarPdfCita(99);
      } catch (e) {
        return e as ApiError;
      }
      throw new Error("expected throw");
    })();

    expect(error.statusCode).toBe(404);
  });

  it("notes a missing photo instead of failing", async () => {
    const { service, storage } = build();
    // foto_url stays null in the default detail.

    const text = await pdfText(await service.generarPdfCita(7));

    expect(text).toContain("Sin foto registrada");
    expect(storage.obtenerFotoPublica).not.toHaveBeenCalled();
  });

  it("embeds a supported PNG photo without adding a fallback note", async () => {
    const { service } = build(makeCitas({
      obtenerConVehiculo: vi.fn().mockResolvedValue(
        citaDetalle({ vehiculo: { placa: "X1", marca: "Kia", modelo: "Rio", anio: 2020, color: "Azul", foto_url: "https://p.supabase.co/storage/v1/object/public/vehiculos/v1/foto.png", id_cliente: 1 } })
      ),
    }));

    const text = await pdfText(await service.generarPdfCita(7));

    expect(text).not.toContain("Formato de foto no soportado");
    expect(text).not.toContain("Foto no disponible");
  });

  it("degrades gracefully when the photo bytes are not JPG/PNG", async () => {
    const { service } = build(
      makeCitas({
        obtenerConVehiculo: vi.fn().mockResolvedValue(
          citaDetalle({ vehiculo: { placa: "X1", marca: "Kia", modelo: "Rio", anio: 2020, color: "Azul", foto_url: "https://p.supabase.co/storage/v1/object/public/vehiculos/v1/foto.webp", id_cliente: 1 } })
        ),
      }),
      makeClientes(),
      makeStorage({ obtenerFotoPublica: vi.fn().mockResolvedValue(Buffer.from([0, 1, 2, 3, 4, 5, 6, 7])) })
    );

    const text = await pdfText(await service.generarPdfCita(7));

    expect(text).toContain("Formato de foto no soportado");
  });

  it("degrades gracefully when the photo download throws", async () => {
    const { service } = build(
      makeCitas({
        obtenerConVehiculo: vi.fn().mockResolvedValue(
          citaDetalle({ vehiculo: { placa: "X1", marca: "Kia", modelo: "Rio", anio: 2020, color: "Azul", foto_url: "https://p.supabase.co/storage/v1/object/public/vehiculos/v1/foto.png", id_cliente: 1 } })
        ),
      }),
      makeClientes(),
      makeStorage({ obtenerFotoPublica: vi.fn().mockRejectedValue(new Error("storage down")) })
    );

    const text = await pdfText(await service.generarPdfCita(7));

    expect(text).toContain("Foto no disponible");
  });
});

describe("Marca de agua del logo", () => {
  it("genera el PDF sin marca cuando no se pasan bytes del logo", async () => {
    const { service } = build();
    const bytes = await service.generarPdfCita(7);

    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    expect(Buffer.from(bytes).toString("latin1")).not.toContain("/Image");
  });

  it("embebe el logo como imagen (XObject) cuando recibe bytes PNG", async () => {
    const { service } = build();

    const bytes = await service.generarPdfCita(7, PNG_1X1);
    const doc = await PDFDocument.load(bytes);

    expect(doc.getPageCount()).toBe(1);
    // pdf-lib dibuja el watermark como un XObject de imagen con /Subtype /Image.
    expect(Buffer.from(bytes).toString("latin1")).toContain("/Image");
  });

  it("embebe el logo real del repo (Views/img/logo.png) sin fallar", async () => {
    const logoPath = join(__dirname, "../../../Views/img/logo.png");
    if (!existsSync(logoPath)) {
      // El repo del backend por sí solo no incluye el frontend: se saltea.
      return;
    }
    const { service } = build();
    const logoBytes = new Uint8Array(readFileSync(logoPath));

    const bytes = await service.generarPdfCita(7, logoBytes);
    const doc = await PDFDocument.load(bytes);

    expect(doc.getPageCount()).toBe(1);
    expect(Buffer.from(bytes).toString("latin1")).toContain("/Image");
  });
});

describe("ReciboPdfService.obtenerCodigoCita", () => {
  it("pads the 1-based ordinal to three digits", async () => {
    const { service } = build(makeCitas({ contarHasta: vi.fn().mockResolvedValue(2) }));

    expect(await service.obtenerCodigoCita(7)).toBe("CITA-002");
  });

  it("falls back to the id when the ordinal count is zero", async () => {
    const { service } = build(makeCitas({ contarHasta: vi.fn().mockResolvedValue(0) }));

    expect(await service.obtenerCodigoCita(7)).toBe("CITA-007");
  });

  it("does not pad a three-digit ordinal", async () => {
    const { service } = build(makeCitas({ contarHasta: vi.fn().mockResolvedValue(123) }));

    expect(await service.obtenerCodigoCita(1)).toBe("CITA-123");
  });
});

describe("ReciboPdfService.generarPdfServicio", () => {
  it("throws 404 when the service order does not exist", async () => {
    const { service } = build();

    await expect(service.generarPdfServicio(5)).rejects.toBeInstanceOf(ApiError);
  });

  it("renders the order, its parts and the computed total", async () => {
    const { service } = build(
      makeCitas(),
      makeClientes(),
      makeStorage(),
      makeServicios({
        obtenerConDetalles: vi.fn().mockResolvedValue({
          servicio: { id: 5, id_vehiculo: 1, descripcion: "Frenos", mano_obra: 100, tiempo_trabajo: 90, fecha: "2026-05-02", concluido_at: "2026-05-02T10:00:00Z", concluido_por: "admin@test.com" },
          vehiculo: { placa: "ZZ9", marca: "Ford", modelo: "Fiesta", anio: 2018, color: "Gris", foto_url: null, id_cliente: 1 },
          consumos: [
            { cantidad: 2, precio_unitario: 50, repuesto_nombre: "Pastilla", repuesto_marca: "Bosch", repuesto_tamano: "Std", repuesto_nro_parte: "P-1" },
          ],
        }),
      })
    );

    const bytes = await service.generarPdfServicio(5);
    const text = await pdfText(bytes);

    expect(text).toContain("RECIBO DE SERVICIO");
    expect(text).toContain("R-5");
    expect(text).toContain("Pastilla");
    expect(text).toContain("TOTAL");
  });

  it("renders an empty-order note when there are no consumptions", async () => {
    const { service } = build(
      makeCitas(),
      makeClientes(),
      makeStorage(),
      makeServicios({
        obtenerConDetalles: vi.fn().mockResolvedValue({
          servicio: { id: 5, id_vehiculo: 1, descripcion: null, mano_obra: 0, tiempo_trabajo: 0, fecha: null, concluido_at: "2026-05-02T10:00:00Z", concluido_por: "admin@test.com" },
          vehiculo: { placa: "ZZ9", marca: "Ford", modelo: "Fiesta", anio: null, color: null, foto_url: null, id_cliente: 1 },
          consumos: [],
        }),
      })
    );

    const text = await pdfText(await service.generarPdfServicio(5));

    expect(text).toContain("Sin repuestos registrados");
  });

  it("throws 409 when the order is not yet concluded", async () => {
    const { service } = build(
      makeCitas(),
      makeClientes(),
      makeStorage(),
      makeServicios({
        obtenerConDetalles: vi.fn().mockResolvedValue({
          servicio: { id: 5, id_vehiculo: 1, descripcion: null, mano_obra: 0, tiempo_trabajo: 0, fecha: null, concluido_at: null, concluido_por: null },
          vehiculo: { placa: "ZZ9", marca: "Ford", modelo: "Fiesta", anio: null, color: null, foto_url: null, id_cliente: 1 },
          consumos: [],
        }),
      })
    );

    await expect(service.generarPdfServicio(5)).rejects.toBeInstanceOf(ApiError);
  });
});
