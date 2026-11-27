/**
 * `DELETE /api/comentarios/[id]`.
 *
 * ADMIN only: moderation of an inappropriate review is removal, performed by
 * the mechanic - the MVP has no edit flow for comments (see
 * `lib/validations/comentario.validation.ts`), and no endpoint lets a customer
 * delete their own review either.
 *
 * No `GET /api/comentarios/[id]` in the MVP, deliberately: the public surface is
 * a LIST (the testimonials section), and a detail endpoint would only be a way
 * to probe ids. `DELETE` answers `204 No Content`, so a missing row has to carry
 * its explanation in the error body instead - which `ComentarioService.eliminar`
 * does with a 404.
 */
import { NextRequest } from "next/server";

import { getUser } from "@/lib/auth/get-user";
import { requireAdmin } from "@/lib/auth/permissions";
import { handleApiError } from "@/lib/errors/error-handler";
import { ComentarioService } from "@/application/use-cases";
import { SupabaseClienteRepository } from "@/cliente/infrastructure/repositories/supabase-cliente.repository";
import { SupabaseComentarioRepository } from "@/comentario/infrastructure/repositories/supabase-comentario.adapter";
import { noContent } from "@/lib/utils/response";

import { parseIdParam } from "@/app/api/_lib/route-helpers";

export const dynamic = "force-dynamic";

const comentarios = new ComentarioService(new SupabaseComentarioRepository(), new SupabaseClienteRepository());

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAdmin(await getUser(request));

    const id = parseIdParam(params.id, "id del comentario");
    await comentarios.eliminar(id);

    return noContent();
  } catch (error) {
    return handleApiError(error);
  }
}
