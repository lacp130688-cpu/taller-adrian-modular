-- 0021_cita_confirmacion.sql
-- =============================================================================
-- CONFIRMACION DE CITAS POR PARTE DEL CLIENTE
--
-- Una cita reservada puede quedar PENDIENTE de confirmar. La regla decidida por
-- el dueno del taller es:
--
--   - Cita creada con MAS de 24 h de anticipacion -> nace PENDIENTE.
--     El plazo para confirmar vence 24 h antes del inicio de la cita.
--   - Cita creada con 24 h o menos de anticipacion -> se CONFIRMA
--     AUTOMATICAMENTE en el instante de crearla.
--   - Si el cliente no confirma antes del plazo NO se cancela nada: la cita
--     sigue PROGRAMADA, sigue ocupando el horario, y el panel la muestra como
--     "fuera de plazo" para que el admin decida.
--
-- POR QUE UNA COLUMNA Y NO UN ESTADO NUEVO
-- `cita_mecanica.estado` tiene un CHECK con el conjunto cerrado
-- PROGRAMADA / ATENDIDA / CANCELADA (ver 0001_capacidades_extendidas.sql). La
-- confirmacion NO es un estado de la cita: es un dato propio (cuando confirmo
-- el cliente). Guardarlo en un timestamp permite derivar sin ambiguedad:
--
--   CONFIRMADA      -> confirmada_en IS NOT NULL
--   PENDIENTE       -> confirmada_en IS NULL y el plazo aun no vencio
--   FUERA_DE_PLAZO  -> confirmada_en IS NULL y el plazo ya vencio
--
-- Esos tres valores se calculan en el backend/frontend; NO se persisten.
--
-- POR QUE NULLABLE Y SIN DEFAULT
-- La columna se agrega a una tabla que ya tiene filas. Un default `now()`
-- afirmaria que todas las citas historicas fueron confirmadas, que es falso.
-- NULL significa "todavia no confirmada": el codigo decide si esta pendiente o
-- fuera de plazo comparando con la fecha/hora de la cita.
--
-- ORDEN DE EJECUCION: se puede correr completo y de nuevo sin errores.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- PASO 1 - COLUMNA
-- ---------------------------------------------------------------------------
ALTER TABLE cita_mecanica
  ADD COLUMN IF NOT EXISTS confirmada_en TIMESTAMPTZ;

COMMENT ON COLUMN cita_mecanica.confirmada_en IS
  'Momento en que el cliente (o el admin por el cliente) confirmo la asistencia. NULL = sin confirmar: la cita sigue PROGRAMADA y ocupa el horario; el panel la muestra como pendiente o fuera de plazo segun la fecha/hora.';

-- ---------------------------------------------------------------------------
-- PASO 2 - INDICE PARCIAL PARA EL PANEL
-- ---------------------------------------------------------------------------
-- El panel del admin consulta las citas que siguen PROGRAMADAS y sin confirmar
-- (para marcarlas como pendientes o fuera de plazo). El indice parcial solo
-- ocupa esas filas, no toda la tabla.
CREATE INDEX IF NOT EXISTS cita_mecanica_pendientes_confirmacion_idx
  ON cita_mecanica (fecha, hora)
  WHERE estado = 'PROGRAMADA' AND confirmada_en IS NULL;

COMMENT ON INDEX cita_mecanica_pendientes_confirmacion_idx IS
  '0021: citas PROGRAMADA sin confirmar, ordenadas por fecha/hora para el panel.';

-- ---------------------------------------------------------------------------
-- PASO 3 - VERIFICACION
-- ---------------------------------------------------------------------------
-- SELECT column_name, data_type, is_nullable
-- FROM information_schema.columns
-- WHERE table_name = 'cita_mecanica' AND column_name = 'confirmada_en';
--
-- SELECT indexname, indexdef
-- FROM pg_indexes
-- WHERE tablename = 'cita_mecanica'
--   AND indexname = 'cita_mecanica_pendientes_confirmacion_idx';
