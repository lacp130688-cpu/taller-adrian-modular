-- 0020_cliente_rango.sql
-- =============================================================================
-- Cada cliente puede tener un RANGO que describe su relacion con el taller:
--
--   RECURRENTE  - vuelve periodicamente a reparar su vehiculo o sus vehiculos.
--   RECOMENDADO - llego porque un cliente RECURRENTE se lo recomendo.
--   CONOCIO     - tiene parentesco o amistad con el administrador/mecanico.
--
-- POR QUE ES NULLABLE
-- La columna se agrega a una tabla que ya tiene filas. Poner un DEFAULT
-- 'RECURRENTE' afirmaria que TODOS los clientes historicos son recurrentes, que
-- es una suposicion falsa. NULL significa "todavia sin clasificar": el admin lo
-- asigna cuando edita el cliente, y el panel lo muestra como tal.
--
-- POR QUE UN CHECK Y NO UN TRIGGER
-- `rango` es un dominio de la MISMA fila. Un CHECK lo valida en cada INSERT y
-- UPDATE sin triggers ni codigo de aplicacion; la API sigue siendo la puerta
-- estricta (mensajes en espanol) y la base es la red.
--
-- ORDEN DE EJECUCION: se puede correr completo y de nuevo sin errores.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- PASO 1 - COLUMNA
-- ---------------------------------------------------------------------------
ALTER TABLE cliente
  ADD COLUMN IF NOT EXISTS rango TEXT;

COMMENT ON COLUMN cliente.rango IS
  'RECURRENTE: cliente habitual. RECOMENDADO: llego por recomendacion de un recurrente. CONOCIO: familiar o amistad del mecanico. NULL = sin clasificar.';

-- ---------------------------------------------------------------------------
-- PASO 2 - RESTRICCION
-- ---------------------------------------------------------------------------
-- `DROP ... IF EXISTS` hace que el bloque se pueda volver a correr.
ALTER TABLE cliente DROP CONSTRAINT IF EXISTS cliente_rango_chk;

ALTER TABLE cliente ADD CONSTRAINT cliente_rango_chk
  CHECK (rango IS NULL OR rango IN ('RECURRENTE', 'RECOMENDADO', 'CONOCIO'));

-- ---------------------------------------------------------------------------
-- PASO 3 - VERIFICACION
-- ---------------------------------------------------------------------------
-- SELECT column_name, data_type, is_nullable
-- FROM information_schema.columns
-- WHERE table_name = 'cliente' AND column_name = 'rango';
--
-- SELECT conname, pg_get_constraintdef(oid) AS definicion
-- FROM pg_constraint
-- WHERE conrelid = 'cliente'::regclass AND conname = 'cliente_rango_chk';

-- ---------------------------------------------------------------------------
-- PASO 4 - PRUEBA DE FUEGO (opcional; el INSERT debe FALLAR con 23514)
-- ---------------------------------------------------------------------------
-- INSERT INTO cliente (nombre, telefono, rango) VALUES ('Prueba Rango', '70000000', 'OTRO');
