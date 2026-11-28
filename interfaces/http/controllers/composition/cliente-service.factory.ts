/**
 * HTTP composition root for the cliente service.
 *
 * Every call builds a fresh service, so each consumer keeps its own
 * module-scoped instance and its own injected repository.
 */
import { ClienteService } from "@/cliente/application/use-cases/cliente.service";
import { SupabaseClienteRepository } from "@/cliente/infrastructure/repositories/supabase-cliente.repository";

export function createClientesService(): ClienteService {
  return new ClienteService(new SupabaseClienteRepository());
}
