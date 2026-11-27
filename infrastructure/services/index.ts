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
export { ClienteService } from "./cliente.service";

export { VehiculoService } from "./vehiculo.service";

export { CitaService } from "./cita.service";
export type { DisponibilidadDia, EstadoCitaEntrada, FranjaDisponibilidad } from "./cita.service";

export { HorarioBloqueadoService } from "./horario-bloqueado.service";

export { ServicioService } from "./servicio.service";
export type {
  CostoServicio,
  ConsumoActualizacionInput,
  ConsumoRegistroInput,
} from "./servicio.service";

export { RepuestoService } from "./repuesto.service";

export { InventarioService } from "./inventario.service";
export type { RepuestoConStock } from "./inventario.service";

export { ComentarioService, CITAS_ATENDIDAS_MINIMAS } from "./comentario.service";
export type { ComentarioPublico } from "./comentario.service";
