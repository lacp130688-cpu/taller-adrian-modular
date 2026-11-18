-- 0019_bloqueo_abastecimiento.sql
-- =============================================================================
-- Un bloqueo de agenda puede tener un PROPOSITO:
--   - GENERAL:        cerrar horas para trabajar y no recibir citas.
--   - ABASTECIMIENTO: reservar una franja para salir a comprar repuestos e
--                     insumos, y que el panel recuerde registrarlos antes de
--                     que la franja termine.
--
-- POR QUE EXISTE
-- El recordatorio no es una alarma del navegador: es un ESTADO guardado en la
-- fila. Mientras `recordatorio_atendido_at` sea NULL, el recordatorio sigue
-- pendiente y el panel lo vuelve a mostrar al abrirse, aunque se haya cerrado
-- la pestaña o reiniciado el equipo. Cuando el admin registra lo comprado (o
-- marca "ya los registré"), se sella la fecha y el aviso desaparece.
--
-- POR QUE UN CHECK Y NO UN TRIGGER
-- `tipo` y `recordatorio_minutos` son dominios de la MISMA fila. Un CHECK los
-- valida en cada INSERT y UPDATE sin triggers ni codigo de aplicacion; la API
-- sigue siendo la puerta estricta (mensajes en espanol) y la base es la red.
--
-- ORDEN DE EJECUCION: se puede correr completo y de nuevo sin errores.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- PASO 1 - COLUMNAS
-- ---------------------------------------------------------------------------
ALTER TABLE horario_bloqueado
  ADD COLUMN IF NOT EXISTS tipo TEXT NOT NULL DEFAULT 'GENERAL';

ALTER TABLE horario_bloqueado
  ADD COLUMN IF NOT EXISTS recordatorio_minutos INTEGER NOT NULL DEFAULT 15;

ALTER TABLE horario_bloqueado
  ADD COLUMN IF NOT EXISTS recordatorio_atendido_at TIMESTAMPTZ;

COMMENT ON COLUMN horario_bloqueado.tipo IS
  'GENERAL: cierre de agenda por cualquier motivo. ABASTECIMIENTO: franja reservada para comprar repuestos e insumos.';

COMMENT ON COLUMN horario_bloqueado.recordatorio_minutos IS
  'Minutos antes de hora_fin en que el panel empieza a recordar registrar lo comprado.';

COMMENT ON COLUMN horario_bloqueado.recordatorio_atendido_at IS
  'Momento en que el admin marco el recordatorio como atendido. NULL = pendiente.';

-- ---------------------------------------------------------------------------
-- PASO 2 - RESTRICCIONES
-- ---------------------------------------------------------------------------
-- `DROP ... IF EXISTS` hace que el bloque se pueda volver a correr.
ALTER TABLE horario_bloqueado DROP CONSTRAINT IF EXISTS horario_bloqueado_tipo_chk;

ALTER TABLE horario_bloqueado ADD CONSTRAINT horario_bloqueado_tipo_chk
  CHECK (tipo IN ('GENERAL', 'ABASTECIMIENTO'));

ALTER TABLE horario_bloqueado DROP CONSTRAINT IF EXISTS horario_bloqueado_recordatorio_chk;

ALTER TABLE horario_bloqueado ADD CONSTRAINT horario_bloqueado_recordatorio_chk
  CHECK (recordatorio_minutos BETWEEN 5 AND 120);

-- ---------------------------------------------------------------------------
-- PASO 3 - INDICE PARCIAL
-- ---------------------------------------------------------------------------
-- La consulta del recordatorio pide exactamente esto: abastecimientos de un dia
-- que todavia no fueron atendidos. El indice parcial es diminuto porque la
-- mayoria de las filas son GENERAL o ya estan atendidas.
CREATE INDEX IF NOT EXISTS horario_bloqueado_abastecimiento_idx
  ON horario_bloqueado (fecha, recordatorio_atendido_at)
  WHERE tipo = 'ABASTECIMIENTO';

-- ---------------------------------------------------------------------------
-- PASO 4 - VERIFICACION
-- ---------------------------------------------------------------------------
-- SELECT column_name, data_type, column_default, is_nullable
-- FROM information_schema.columns
-- WHERE table_name = 'horario_bloqueado'
-- ORDER BY ordinal_position;
--
-- SELECT conname, pg_get_constraintdef(oid) AS definicion
-- FROM pg_constraint
-- WHERE conrelid = 'horario_bloqueado'::regclass
--   AND conname IN ('horario_bloqueado_tipo_chk', 'horario_bloqueado_recordatorio_chk');

-- ---------------------------------------------------------------------------
-- PASO 5 - PRUEBA DE FUEGO (opcional; cada INSERT debe FALLAR con 23514)
-- ---------------------------------------------------------------------------
-- INSERT INTO horario_bloqueado (fecha, hora_inicio, hora_fin, tipo)
-- VALUES (CURRENT_DATE, '09:00', '10:00', 'OTRO');
--
-- INSERT INTO horario_bloqueado (fecha, hora_inicio, hora_fin, tipo, recordatorio_minutos)
-- VALUES (CURRENT_DATE, '11:00', '12:00', 'ABASTECIMIENTO', 0);
