/**
 * Carga el logo de la empresa (PNG) servido como asset estático del worker
 * (`public/logo.png`) para usarlo como marca de agua en los PDFs.
 *
 * Es tolerante a fallos a propósito: si el asset no está disponible o la
 * descarga falla, devuelve `undefined` y los PDFs se generan sin marca de
 * agua (mismo criterio de degradación que la foto del vehículo).
 */
export async function cargarLogoPng(requestUrl: string): Promise<Uint8Array | undefined> {
  try {
    const res = await fetch(new URL("/logo.png", requestUrl), { signal: AbortSignal.timeout(5000) });
    if (!res.ok) {
      return undefined;
    }
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    return undefined;
  }
}