/**
 * HTTP composition root for the servicio service.
 *
 * Every call builds a fresh service and fresh adapters, preserving the distinct
 * module-scoped instance that each controller owns today.
 */
import { ServicioService } from "@/servicio/application/use-cases/servicio.service";
import { SupabaseCitaRepository, SupabaseVehiculosParaCita } from "@/cita/infrastructure/repositories/supabase-cita.adapter";
import { SupabaseRepuestoRepository, SupabaseInventarioRepository } from "@/inventario/infrastructure/repositories/supabase-repuesto-inventario.adapter";
import { SupabaseServicioRepository } from "@/servicio/infrastructure/repositories/supabase-servicio.adapter";

export function createServicioService(): ServicioService {
  const servicios = new SupabaseServicioRepository();
  const vehiculos = new SupabaseVehiculosParaCita();
  const repuestos = new SupabaseRepuestoRepository();
  const inventario = new SupabaseInventarioRepository();
  const citas = new SupabaseCitaRepository();

  return new ServicioService(servicios, vehiculos, repuestos, inventario, citas);
}
