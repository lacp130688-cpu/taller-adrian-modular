/**
 * Extracts the storage path from a Supabase public URL for bucket `vehiculos`.
 *
 * The public URL format is typically:
 * `https://<project-ref>.supabase.co/storage/v1/object/public/vehiculos/<path>`
 *
 * Returns the path component after `/vehiculos/`, or `null` if it cannot be
 * parsed. Query strings/fragments are stripped if present.
 */
export function pathFromPublicUrl(publicUrl: string | null | undefined): string | null {
  if (typeof publicUrl !== "string" || publicUrl.trim().length === 0) {
    return null;
  }

  try {
    const url = new URL(publicUrl);

    // Try to find `/vehiculos/` in the pathname
    const pathname = url.pathname;
    const marker = "/vehiculos/";

    const idx = pathname.indexOf(marker);
    if (idx >= 0) {
      const candidate = pathname.slice(idx + marker.length);
      if (candidate.length === 0) {
        return null;
      }
      // Decode in case of encoded chars; Supabase typically uses raw paths
      try {
        return decodeURIComponent(candidate);
      } catch {
        return candidate;
      }
    }

    // Fallback: also check if the URL ends with bucket/vehiculos style? maybe different
    // but above should cover standard public URL
    return null;
  } catch {
    // Not a valid URL; try naive split as last resort
    const parts = publicUrl.split("/vehiculos/");
    if (parts.length === 2) {
      const rest = parts[1].split("#")[0].split("?")[0];
      return rest.length > 0 ? rest : null;
    }
    return null;
  }
}
