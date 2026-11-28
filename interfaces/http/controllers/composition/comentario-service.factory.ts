/**
 * HTTP composition root for the comentario service.
 *
 * Every call builds a fresh service with a fresh repository pair, preserving
 * the module-scoped identity of each consumer.
 */
import { ComentarioService } from "@/comentario/application/use-cases/comentario.service";
import { SupabaseClienteRepository } from "@/cliente/infrastructure/repositories/supabase-cliente.repository";
import { SupabaseComentarioRepository } from "@/comentario/infrastructure/repositories/supabase-comentario.adapter";

export function createComentarioService(): ComentarioService {
  return new ComentarioService(new SupabaseComentarioRepository(), new SupabaseClienteRepository());
}
