/**
 * middleware.ts — CORS + rate limiting para la API.
 *
 * CORS
 * The frontend is a static site served from a different origin than this
 * API (e.g. http://localhost:8080 -> http://localhost:3000), so the
 * browser enforces CORS on every call. Every authenticated request carries
 * an `Authorization` header, which makes it PREFLIGHTED: the browser sends
 * an OPTIONS request first, and without a 204 + CORS headers the real
 * request never happens. Route handlers only export GET/POST/PATCH/DELETE,
 * so Next.js would answer OPTIONS with 405 and no CORS headers - breaking
 * every single call from the browser.
 *
 * The JWT travels in the Authorization header, not in cookies, so these
 * requests are not "credentialed" in the CORS sense and
 * `Access-Control-Allow-Origin: *` is safe. To lock the API down to a
 * single origin in production, set CORS_ALLOWED_ORIGIN (e.g.
 * https://taller.example.com) in `.env`.
 *
 * RATE LIMITING
 * A fixed-window limiter (KV-backed, see `lib/rate-limit.ts`) runs here,
 * before routing, for every /api/* request except OPTIONS preflights:
 *
 *   - /api/auth/*          -> 10/min por IP (protege login/registro).
 *   - GET /api/comentarios -> 60/min por IP (único endpoint público con DB).
 *   - cualquier otro /api  -> 300/min por IP (generoso: corta loops, no al usuario).
 *
 * La LECTURA del contador es síncrona (es el gate real); la ESCRITURA del
 * incremento va en background con `ctx.waitUntil`: KV limita escrituras por
 * clave (~1/seg) y esperarlas en el camino crítico agregaba ~1s por request.
 *
 * FAIL-OPEN BY DESIGN: cualquier fallo del limiter (KV caído, binding ausente
 * en dev, contexto no disponible) PERMITE la solicitud y lo loguea. El rate
 * limit es protección, no debe poder tumbar la API.
 */
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { FixedWindowRateLimiter, type KvLike } from "@/Core/rate-limit";

/** Origin allowed to call the API. Default "*": every origin (local dev). */
const ALLOWED_ORIGIN = process.env.CORS_ALLOWED_ORIGIN?.trim() || "*";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400",
};

interface GrupoRateLimit {
  /** Nombre del grupo: aísla las cuentas por KEY, no por matcher. */
  nombre: string;
  /** Solicitudes permitidas dentro de la ventana. */
  limit: number;
  /** Duración de la ventana en segundos. */
  windowSeconds: number;
}

/** Ruta de solicitud -> grupo de límite. */
function grupoPara(pathname: string, method: string): GrupoRateLimit {
  if (method === "GET" && pathname.startsWith("/api/comentarios")) {
    return { nombre: "comentarios", limit: 60, windowSeconds: 60 };
  }
  if (pathname.startsWith("/api/auth/")) {
    return { nombre: "auth", limit: 10, windowSeconds: 60 };
  }
  return { nombre: "general", limit: 300, windowSeconds: 60 };
}

/**
 * Evalúa el rate limit de una solicitud. Devuelve `null` cuando la solicitud
 * puede seguir, o los segundos a esperar cuando debe responderse 429.
 *
 * TODO el bloque está envuelto en try/catch: el limiter NUNCA rompe la API.
 */
async function evaluarRateLimit(request: NextRequest): Promise<{ retryAfterSeconds: number } | null> {
  try {
    const cloudflareContext = await getCloudflareContext({ async: true });
    // `CloudflareEnv` no declara el binding: se accede con cast explícito y se
    // trata la ausencia como "sin límite" (quien levante tipos con wrangler
    // types sumará el binding a CloudflareEnv sin tocar esta línea).
    const kvBinding = (cloudflareContext.env as { RATE_LIMIT_KV?: KvLike }).RATE_LIMIT_KV;
    if (!kvBinding) {
      // Sin binding (next dev / tests): la API funciona sin límite. En
      // producción el binding existe porque wrangler.jsonc lo define.
      return null;
    }

    const limiter = new FixedWindowRateLimiter(kvBinding);

    const url = new URL(request.url);
    const grupo = grupoPara(url.pathname, request.method);

    const ip =
      request.headers.get("cf-connecting-ip") ??
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      "local";

    // Escritura NO bloqueante: `ctx.waitUntil` mete el incremento en
    // background. La lectura sigue siendo síncrona (es el gate real).
    const maybeCtx = cloudflareContext as {
      ctx?: { waitUntil?: (promise: Promise<void>) => void };
    };
    const schedulePut = maybeCtx.ctx?.waitUntil
      ? maybeCtx.ctx.waitUntil.bind(maybeCtx.ctx)
      : undefined;

    const decision = await limiter.check(
      `api:${grupo.nombre}:${ip}`,
      grupo.limit,
      grupo.windowSeconds,
      schedulePut
    );

    if (!decision.allowed) {
      return { retryAfterSeconds: decision.retryAfterSeconds ?? grupo.windowSeconds };
    }

    return null;
  } catch (error) {
    // Fail-open: loguear y dejar pasar. Nunca derribar la API por el limiter.
    console.error("[rate-limit] fallo inesperado; se permite la solicitud:", error);
    return null;
  }
}

export async function middleware(request: NextRequest) {
  if (request.method === "OPTIONS") {
    return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
  }

  const limitado = await evaluarRateLimit(request);
  if (limitado !== null) {
    return new NextResponse(
      JSON.stringify({
        success: false,
        error: {
          code: "TOO_MANY_REQUESTS",
          message: "Demasiadas solicitudes. Intenta de nuevo en un momento.",
          details: [],
        },
      }),
      {
        status: 429,
        headers: {
          ...CORS_HEADERS,
          "content-type": "application/json",
          "retry-after": String(limitado.retryAfterSeconds),
        },
      }
    );
  }

  const respuesta = NextResponse.next();
  Object.entries(CORS_HEADERS).forEach(([clave, valor]) => {
    respuesta.headers.set(clave, valor);
  });

  return respuesta;
}

/** Apply only to the API: pages and static files are unaffected. */
export const config = {
  matcher: "/api/:path*",
};