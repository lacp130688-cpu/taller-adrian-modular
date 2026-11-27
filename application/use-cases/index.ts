/**
 * Barrel for the service layer.
 *
 * Route handlers import services from `@/lib/services` and never reach into a
 * repository. A service is the only thing allowed to decide an HTTP status or
 * write a Spanish end-user message.
 *
 * Every service takes its repositories through the constructor with production
 * defaults, so a route handler can just do `new ClienteService()` while a test
 * can inject fakes.
 */
export { ClienteService } from "@/cliente/application/use-cases/cliente.service";

export { VehiculoService } from "@/vehiculo/application/use-cases/vehiculo.service";

export { CitaService } from "@/cita/application/use-cases/cita.service";
export type { DisponibilidadDia, EstadoCitaEntrada, FranjaDisponibilidad } from "@/cita/application/use-cases/cita.service";

export { HorarioBloqueadoService } from "@/horario-bloqueado/application/use-cases/horario-bloqueado.service";

export { ServicioService } from "@/servicio/application/use-cases/servicio.service";
export type {
  CostoServicio,
  ConsumoActualizacionInput,
  ConsumoRegistroInput,
} from "@/servicio/application/use-cases/servicio.service";

export { RepuestoService } from "@/inventario/application/use-cases/repuesto.service";

export { InventarioService } from "@/inventario/application/use-cases/inventario.service";
export type { RepuestoConStock } from "@/inventario/application/use-cases/inventario.service";

export { ComentarioService, CITAS_ATENDIDAS_MINIMAS } from "@/comentario/application/use-cases/comentario.service";
export type { ComentarioPublico } from "@/comentario/application/use-cases/comentario.service";
