/** Compatibility re-export. The schema now lives in the application layer. */
export {
  HorarioBloqueadoCreateSchema,
  HorarioBloqueadoUpdateSchema,
  HorarioBloqueadoConflictosQuerySchema,
  AbastecimientoAtenderSchema,
} from "@/horario-bloqueado/application/dto/horario-bloqueado.validation";
export type {
  HorarioBloqueadoCreateInput,
  HorarioBloqueadoConflictosQuery,
  HorarioBloqueadoUpdateInput,
  AbastecimientoAtenderInput,
} from "@/horario-bloqueado/application/dto/horario-bloqueado.validation";
