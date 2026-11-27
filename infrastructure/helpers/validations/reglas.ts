/**
 * Compatibility re-export. Rule constants now live in the application
 * layer; this path is kept so existing callers resolve the same values.
 */
export {
  APELLIDOS_PERSONA_MENSAJE,
  APELLIDOS_PERSONA_REGEX,
  MARCAS_VEHICULO,
  MARCA_MAX,
  MODELO_VEHICULO_MENSAJE,
  MODELO_VEHICULO_REGEX,
  NOMBRE_PERSONA_MENSAJE,
  NOMBRE_PERSONA_REGEX,
  NOMBRES_PERSONA_MENSAJE,
  NOMBRES_PERSONA_REGEX,
  PLACA_MENSAJE,
  PLACA_MAX,
  PLACA_REGEX,
  REPUESTO_NOMBRE_MENSAJE,
  REPUESTO_NOMBRE_REGEX,
  TELEFONO_LARGO,
  TELEFONO_MENSAJE,
  TELEFONO_REGEX,
  canonizarMarcaVehiculo,
  nombreCompletoPersona,
  partirNombreCompletoPersona,
} from "@/application/helpers/validations/reglas";
export type { MarcaVehiculo } from "@/application/helpers/validations/reglas";
