/**
 * `GET /api/citas/:id/pdf`.
 *
 * Genera y devuelve el PDF de comprobante de cita.
 * 
 * Acceso:
 * - ADMIN o CLIENTE dueño del vehículo de la cita
 * 
 * Respuesta: `application/pdf` (stream binario) con `Content-Disposition: inline; filename="cita-{codigo}.pdf"`
 * NOTA: No usa `ok()` (es binario, no JSON).
 */
import { NextRequest, NextResponse } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { isAdmin } from "@/lib/auth/permissions";
import { requireClienteId } from "@/lib/auth/own";
import { handleApiError } from "@/lib/errors/error-handler";
import { cargarLogoPng } from "@/lib/pdf/logo";
import { CitaService } from "@/cita/application/use-cases/cita.service";
import {
  SupabaseBloqueosParaCita,
  SupabaseCitaRepository,
  SupabaseServiciosParaCita,
  SupabaseVehiculosParaCita,
} from "@/cita/infrastructure/repositories/supabase-cita.adapter";
import { ReciboPdfService } from "@/infrastructure/helpers/pdf/recibo-pdf.service";
import { parseIdParam } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const pdfService = new ReciboPdfService();
const citas = new CitaService(
  new SupabaseCitaRepository(),
  new SupabaseVehiculosParaCita(),
  new SupabaseBloqueosParaCita(),
  new SupabaseServiciosParaCita()
);

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const id = parseIdParam(params.id, "id de la cita");

    // Acceso: ADMIN, o CLIENTE dueño del vehículo de la cita.
    // El dueño pasa por `obtenerDeCliente`, que devuelve 404 cuando la cita no
    // es suya (mismo criterio que /api/mis-citas): no se revela si el id existe.
    const user = await getUser(request);
    if (!isAdmin(user)) {
      const idCliente = await requireClienteId(request);
      await citas.obtenerDeCliente(idCliente, id);
    }

    const logoPng = await cargarLogoPng(request.url);
    const pdfBytes = await pdfService.generarPdfCita(id, logoPng);
    const codigo = await pdfService.obtenerCodigoCita(id);
    return new NextResponse(pdfBytes as unknown as BodyInit, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="cita-${codigo}.pdf"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}