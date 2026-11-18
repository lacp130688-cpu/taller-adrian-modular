-- =============================================================================
-- 0006_indices.sql — ÍNDICES PARA LOS PATHS DE LECTURA MÁS FRECUENTES
--
-- La auditoría de escalabilidad (2026-10) detectó que ninguna migración creó
-- índices: las FK y `cita_mecanica.fecha` se recorrían por seq scan. Con pocas
-- filas no se nota, pero cada query de este backend cae en estos paths:
--
--   - mis-citas / historial  -> `cita_mecanica.id_vehiculo` (y por lo tanto
--                               `vehiculo.id_cliente` para llegar al cliente).
--   - disponibilidad/listado -> `cita_mecanica.fecha` (búsqueda por franja).
--   - costo real / recibo    -> `consumo.id_servicio`.
--   - stock derivado         -> `movimiento_inventario.id_repuesto` (ledger).
--   - gate de comentarios    -> conteo de citas `ATENDIDA` por vehículo.
--   - testimonios públicos   -> `comentario` ordenado por created_at DESC.
--
-- Todos los índices son ADD-ONs no destructivos: CREATE INDEX IF NOT EXISTS,
-- reversibles con DROP INDEX. Postgres ya creó los índices de PK y el UNIQUE
-- de (fecha, hora_inicio) en horario_bloqueado; esto cubre el resto.
-- =============================================================================

-- Vehículos de un cliente (mis-vehiculos, historiales, borrados en cascada).
CREATE INDEX IF NOT EXISTS vehiculo_id_cliente_idx
  ON vehiculo (id_cliente);

-- Citas de un vehículo (mis-citas, historial por vehículo, DELETE en cascada).
CREATE INDEX IF NOT EXISTS cita_mecanica_id_vehiculo_idx
  ON cita_mecanica (id_vehiculo);

-- Búsqueda de franjas por fecha: disponibilidad y el calendario del admin.
-- PostgREST resuelve `.eq("fecha", ...)` y los ORDER BY por fecha con esto.
CREATE INDEX IF NOT EXISTS cita_mecanica_fecha_idx
  ON cita_mecanica (fecha);

-- Conteo de citas previas ATENDIDA por vehículo (gate de comentarios y
-- reportes por estado). Índice parcial: solo ocupa las filas que el conteo lee.
CREATE INDEX IF NOT EXISTS cita_mecanica_id_vehiculo_atendida_idx
  ON cita_mecanica (id_vehiculo)
  WHERE estado = 'ATENDIDA';

-- Órdenes de servicio de un vehículo (historial técnico, costo acumulado).
CREATE INDEX IF NOT EXISTS servicio_mecanico_id_vehiculo_idx
  ON servicio_mecanico (id_vehiculo);

-- Líneas de consumo de una orden (cálculo de costo real, recibo PDF).
CREATE INDEX IF NOT EXISTS consumo_id_servicio_idx
  ON consumo (id_servicio);

-- Líneas de consumo de un repuesto (reportes de uso, restricción RESTRICT).
CREATE INDEX IF NOT EXISTS consumo_id_repuesto_idx
  ON consumo (id_repuesto);

-- Ledger de inventario por repuesto: es la base del stock derivado, que
-- agrega SIEMPRE sobre este FK.
CREATE INDEX IF NOT EXISTS movimiento_inventario_id_repuesto_idx
  ON movimiento_inventario (id_repuesto);

-- Testimonios públicos: el listado de la landing pagina por
-- `ORDER BY created_at DESC, id DESC`; el índice evita el sort completo y
-- hace que la página "saltada" (rango 416) no le cueste nada a la BD.
CREATE INDEX IF NOT EXISTS comentario_publico_orden_idx
  ON comentario (created_at DESC, id DESC);

COMMENT ON INDEX vehiculo_id_cliente_idx IS
  '0006: FK vehiculo.cliente — mis-vehiculos/historial.';
COMMENT ON INDEX cita_mecanica_id_vehiculo_idx IS
  '0006: FK cita.vehiculo — mis-citas, historial.';
COMMENT ON INDEX cita_mecanica_fecha_idx IS
  '0006: disponibilidad y calendario por fecha.';
COMMENT ON INDEX cita_mecanica_id_vehiculo_atendida_idx IS
  '0006: gate de comentarios (>=2 citas ATENDIDA) y conteos por estado.';
COMMENT ON INDEX servicio_mecanico_id_vehiculo_idx IS
  '0006: FK servicio.vehiculo — historial técnico.';
COMMENT ON INDEX consumo_id_servicio_idx IS
  '0006: FK consumo.servicio — costo real del trabajo.';
COMMENT ON INDEX consumo_id_repuesto_idx IS
  '0006: FK consumo.repuesto — uso por repuesto.';
COMMENT ON INDEX movimiento_inventario_id_repuesto_idx IS
  '0006: FK movimiento.repuesto — stock derivado del ledger.';
COMMENT ON INDEX comentario_publico_orden_idx IS
  '0006: orden del listado público de testimonios.';