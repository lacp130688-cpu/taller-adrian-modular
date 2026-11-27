/**
 * `GET /api/servicios/:id/recibo`.
 *
 * Genera y devuelve el PDF del recibo de una orden de servicio (mismo diseño
 * que el comprobante de cita). Solo ADMIN: las órdenes de servicio son
 * recursos de gestión interna del taller.
 *
 * Respuesta: `application/pdf` (stream binario) con
 * `Content-Disposition: inline; filename="recibo-servicio-{id}.pdf"`.
 * No usa `ok()` (es binario, no JSON).
 */
import { NextRequest, NextResponse } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { cargarLogoPng } from "@/lib/pdf/logo";
import { ReciboPdfService } from "@/infrastructure/helpers/pdf/recibo-pdf.service";

import { parseIdParam } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const pdfService = new ReciboPdfService();

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del servicio");
    const logoPng = await cargarLogoPng(request.url);
    const pdfBytes = await pdfService.generarPdfServicio(id, logoPng);
    const codigo = `CITA-${String(id).padStart(3, '0')}`;
    return new NextResponse(pdfBytes as unknown as BodyInit, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="recibo-servicio-${codigo}.pdf"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}