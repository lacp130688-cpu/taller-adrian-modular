/** Compatibility re-export. The schema now lives in the application layer. */
export {
  COLORES_VEHICULO,
  VehiculoCreateSchema,
  VehiculoUpdateSchema,
} from "@/vehiculo/application/dto/vehiculo.validation";
export type {
  ColorVehiculo,
  VehiculoCreateInput,
  VehiculoUpdateInput,
} from "@/vehiculo/application/dto/vehiculo.validation";
