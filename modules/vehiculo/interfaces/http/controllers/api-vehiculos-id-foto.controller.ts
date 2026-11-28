/**
 * `POST|DELETE /api/vehiculos/[id]/foto`.
 *
 * Subida y eliminación de foto del vehículo en Supabase Storage.
 * 
 * Reglas de acceso:
 * - POST: solo ADMIN o CLIENTE dueño del vehículo
 * - DELETE: solo ADMIN o CLIENTE dueño del vehículo
 * 
 * Formato: multipart/form-data con campo `foto` (≤ 5 MB, tipos permitidos: image/jpeg, image/png, image/webp)
 */
import { NextRequest } from "next/server";

import { getClienteAutenticado } from "@/lib/auth/own";
import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { ApiError } from "@/lib/errors/api-error";
import { VehiculoService } from "@/vehiculo/application/use-cases/vehiculo.service";
import { SupabaseVehiculoRepository } from "@/vehiculo/infrastructure/repositories/supabase-vehiculo.adapter";
import { ClienteRepository } from "@/cliente/infrastructure/persistence/cliente.repository";
import { SupabaseAlmacenamientoFotos } from "@/vehiculo/infrastructure/repositories/supabase-vehiculo-fotos.adapter";
import { ok } from "@/lib/utils/response";
import { sanitizeImageContentType, MAX_FOTO_BYTES } from "@/lib/repositories/storage.repository";
import { parseIdParam } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const vehiculos = new VehiculoService(
  new SupabaseVehiculoRepository(),
  new ClienteRepository(),
  new SupabaseAlmacenamientoFotos()
);
const vehiculoRepo = new SupabaseVehiculoRepository();

async function verificarAcceso(request: NextRequest, vehiculoId: number): Promise<void> {
  const user = await getUser(request);

  if (user.role === "ADMIN") {
    return; // Admin tiene acceso total
  }

  if (user.role === "CLIENTE") {
    const cliente = await getClienteAutenticado(request);
    if (cliente.idCliente === null) {
      throw ApiError.unauthorized("Debe iniciar sesión como cliente");
    }

    const vehiculo = await vehiculoRepo.obtenerPorId(vehiculoId);
    if (vehiculo === null) {
      throw ApiError.notFound("Vehículo no encontrado");
    }

    if (vehiculo.id_cliente !== cliente.idCliente) {
      throw ApiError.forbidden();
    }

    return;
  }

  // Otros roles: requieren admin
  requireAdmin(user);
}

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const id = parseIdParam(params.id, "id del vehículo");
    await verificarAcceso(request, id);

    const formData = await request.formData();
    const file = formData.get("foto");

    if (!(file instanceof File)) {
      throw ApiError.badRequest("Se requiere un archivo 'foto' en multipart/form-data");
    }

    if (file.size > MAX_FOTO_BYTES) {
      throw ApiError.badRequest(`El archivo excede el tamaño máximo de ${MAX_FOTO_BYTES / (1024 * 1024)} MB`);
    }

    const contentType = sanitizeImageContentType(file.type);
    if (contentType === null) {
      throw ApiError.badRequest("Formato de imagen no válido. Use JPEG, PNG o WebP");
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const resultado = await vehiculos.subirFoto(id, buffer, contentType);

    return ok({ foto_url: resultado.foto_url }, "Foto del vehículo subida");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const id = parseIdParam(params.id, "id del vehículo");
    await verificarAcceso(request, id);

    await vehiculos.eliminarFoto(id);

    return ok({ foto_url: null }, "Foto del vehículo eliminada");
  } catch (error) {
    return handleApiError(error);
  }
}
