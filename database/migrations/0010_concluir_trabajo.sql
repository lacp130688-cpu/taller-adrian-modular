-- 0010_concluir_trabajo.sql
-- =============================================================================
-- Cierre explicito del trabajo de una orden de servicio (y su reapertura).
--
-- POR QUE EXISTE
-- Hasta ahora una orden se podia editar para siempre: mano de obra, tiempo y
-- repuestos se podian cambiar incluso despues de entregar el auto. Eso rompe la
-- idea de "trabajo terminado" y permite que un recibo ya impreso deje de
-- coincidir con la orden. El cierre congela la orden; reabrirla la descongela.
--
-- QUE HACE
--   1. Agrega `servicio_mecanico.concluido_at` (TIMESTAMPTZ, NULLABLE).
--   2. Agrega `servicio_mecanico.concluido_por` (TEXT, NULLABLE): quien cerro.
--
-- POR QUE DOS COLUMNAS Y NO UN BOOLEAN
-- `concluido_at` guarda CUANDO se cerro y su NULL es la unica fuente de verdad:
-- "NULL = trabajo abierto". `concluido_por` agrega QUIEN lo cerro. Un boolean
-- `concluido` podria quedar en true sin fecha ni autor, que es informacion a
-- medias y no sirve para auditar.
--
-- POR QUE NULLABLE
-- Las ordenes que ya existen no tienen cierre: quedan abiertas (NULL), que es
-- exactamente el estado anterior a esta migracion. No hay backfill a proposito.
--
-- FUENTE DE VERDAD
-- backend/lib/supabase/types.ts (ServicioMecanicoRow) y
-- backend/lib/services/servicio.service.ts (concluir / reabrir).
--
-- COMO SE APLICA: a mano en el SQL Editor de Supabase (este proyecto no tiene
-- CLI de migraciones), igual que el resto.
-- =============================================================================

ALTER TABLE servicio_mecanico
  ADD COLUMN IF NOT EXISTS concluido_at  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS concluido_por TEXT;

COMMENT ON COLUMN servicio_mecanico.concluido_at IS
  'Momento en que se cerro el trabajo. NULL = orden abierta (editable).';
COMMENT ON COLUMN servicio_mecanico.concluido_por IS
  'Email o id del usuario que cerro el trabajo (auditoria).';

-- ---------------------------------------------------------------------------
-- VERIFICACION (debe devolver las dos filas)
-- ---------------------------------------------------------------------------
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'servicio_mecanico'
  AND column_name IN ('concluido_at', 'concluido_por')
ORDER BY column_name;
