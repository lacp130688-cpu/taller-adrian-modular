/**
 * `GET /api/comentarios` and `POST /api/comentarios`.
 *
 * GET is PUBLIC on purpose: the testimonials section of the landing page shows
 * reviews to visitors who are not logged in, so no token is read at all. The
 * projection is built by `ComentarioService.listarPublicos`, which drops
 * `id_cliente` - the public surface never learns which account wrote what.
 *
 * POST is the workshop rule made executable: "para hacer un comentario, si o si
 * el cliente deberá tener un mínimo de 2 citas previas ya hechas". The route
 * only establishes WHO is talking (`requireClienteId`, which needs both the
 * CLIENTE role and a linked `cliente` row); the >= 2 `ATENDIDA` check is
 * `ComentarioService.crear`'s, answered as a 403 with a Spanish explanation.
 *
 * `id_cliente` is never read from the body: it comes from the JWT, so a client
 * cannot review on behalf of another account even by editing the payload.
 */
import { NextRequest } from "next/server";

import { requireClienteId } from "@/lib/auth/own";
import { handleApiError } from "@/lib/errors/error-handler";
import { ComentarioService } from "@/application/use-cases";
import { SupabaseClienteRepository } from "@/cliente/infrastructure/repositories/supabase-cliente.repository";
import { SupabaseComentarioRepository } from "@/comentario/infrastructure/repositories/supabase-comentario.adapter";
import { parsePagination } from "@/lib/utils/pagination";
import { created, ok } from "@/lib/utils/response";
import { ComentarioCreateSchema } from "@/lib/validations";

import { parseBody, toPaginatedData } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const comentarios = new ComentarioService(new SupabaseComentarioRepository(), new SupabaseClienteRepository());

export async function GET(request: NextRequest) {
  try {
    const paginacion = parsePagination(new URL(request.url).searchParams);
    const pagina = await comentarios.listarPublicos(paginacion);

    return ok(toPaginatedData(pagina, paginacion), "Comentarios obtenidos");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const idCliente = await requireClienteId(request);

    const input = parseBody(ComentarioCreateSchema, await request.json());
    const comentario = await comentarios.crear(idCliente, input);

    return created(comentario, "Comentario publicado");
  } catch (error) {
    return handleApiError(error);
  }
}
