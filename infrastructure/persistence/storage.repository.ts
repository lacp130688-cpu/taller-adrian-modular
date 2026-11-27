/**
 * Data access for Supabase Storage (bucket `vehiculos`).
 *
 * The binary files of vehicle photos are never stored in the database - only
 * the public URL (`vehiculo.foto_url`). This repository centralizes all
 * storage operations so that path generation, content-type mapping and error
 * handling remain consistent across routes and services.
 *
 * Notes:
 * - Bucket is `vehiculos` (public). RLS policies at the Storage level control
 *   who can upload/download; ownership checks ("only the owner") are enforced
 *   in the service/route layer (never assumed here).
 * - Paths are opacified (no user-supplied filename extension preserved as-is
 *   from the original name) to avoid leaking information or path traversal.
 * - When deleting the previous photo, the old path is parsed from `foto_url`
 *   because the schema only stores the URL (not the path). If parsing fails,
 *   the deletion is skipped and a debug comment is logged via console.warn
 *   (best-effort cleanup). This is a documented trade-off of not persisting
 *   `foto_path`.
 */
import { randomBytes } from "crypto";

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/errors/api-error";

export const MAX_FOTO_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Maps a MIME content type to a storage extension.
 */
function extFromContentType(contentType: string): string {
  const normalized = contentType.toLowerCase().trim();

  switch (normalized) {
    case "image/jpeg":
    case "image/jpg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    default:
      return "bin";
  }
}

/**
 * Sanitizes a content type to an allowed image MIME type.
 * Returns null if the content type is not in the allowed set.
 */
export function sanitizeImageContentType(contentType: string | null | undefined): string | null {
  if (typeof contentType !== "string") {
    return null;
  }

  const normalized = contentType.toLowerCase().trim();

  if (normalized === "image/jpeg" || normalized === "image/jpg" || normalized === "image/png" || normalized === "image/webp") {
    return normalized;
  }

  return null;
}

export { pathFromPublicUrl } from "@/application/helpers/path-from-public-url";

export interface SubidaFotoResultado {
  path: string;
  url: string;
}

export class StorageRepository {
  /**
   * Sube una foto de vehículo al bucket `vehiculos`.
   *
   * @param vehiculoId ID del vehículo (usado para generar path opaco)
   * @param buffer Buffer con el contenido de la imagen
   * @param contentType MIME type de la imagen (debe ser image/jpeg|png|webp)
   */
  async subirFotoVehiculo(vehiculoId: number, buffer: Buffer, contentType: string): Promise<SubidaFotoResultado> {
    const ext = extFromContentType(contentType);
    const rand = randomBytes(8).toString("hex");
    const ts = Date.now();
    const path = `vehiculo-${vehiculoId}-${ts}-${rand}.${ext}`;

    const admin = getSupabaseAdmin();
    const bucket = admin.storage.from("vehiculos");

    const { error } = await bucket.upload(path, buffer, {
      contentType,
      upsert: false,
    });

    if (error) {
      throw new Error(`Error al subir foto a storage: ${error.message}`);
    }

    const { data } = bucket.getPublicUrl(path);
    const url = data.publicUrl;

    if (typeof url !== "string" || url.length === 0) {
      throw new Error("No se pudo obtener la URL pública de la foto subida");
    }

    return { path, url };
  }

  /**
   * Elimina una foto del bucket `vehiculos` dado su path interno.
   * Si el objeto no existe, el error se ignora (best-effort).
   */
  async eliminarFoto(path: string): Promise<void> {
    if (typeof path !== "string" || path.trim().length === 0) {
      return;
    }

    const admin = getSupabaseAdmin();
    const bucket = admin.storage.from("vehiculos");

    const { error } = await bucket.remove([path]);

    // Ignorar errores de no-existencia (Supabase puede devolver error si no existe)
    if (error) {
      // No lanzar error: limpieza best-effort
      // Se documenta: ignorar errores de no-existencia
      // eslint-disable-next-line no-console
      console.warn(`[storage] No se pudo eliminar foto en path '${path}': ${error.message}`);
    }
  }

  /**
   * Obtiene el buffer de una foto pública desde storage.
   * Lanza ApiError.notFound si no se puede descargar.
   */
  async obtenerFotoPublica(path: string): Promise<Buffer> {
    if (typeof path !== "string" || path.trim().length === 0) {
      throw ApiError.notFound("La foto del vehículo no está disponible");
    }

    const admin = getSupabaseAdmin();
    const bucket = admin.storage.from("vehiculos");

    const { data, error } = await bucket.download(path);

    if (error || data === null || data === undefined) {
      throw ApiError.notFound("La foto del vehículo no está disponible");
    }

    // Convertir Blob a Buffer
    const arrayBuffer = await data.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }
}
