-- 0011_tope_cantidad_repuesto.sql
-- =============================================================================
-- Tope maximo de cantidad de un repuesto/insumo por orden de servicio.
--
-- POR QUE EXISTE
-- Un repuesto tiene una cantidad maxima natural por trabajo: una bateria como
-- maximo 1, un juego de neumaticos como maximo 4, un filtro de aceite como
-- maximo 1. Antes no habia forma de expresar ese tope: se podian cargar 5
-- baterias en la misma orden sin que nada lo impidiera. El tope permite que el
-- panel y la API rechacen consumos que superen la cantidad razonable del item.
--
-- QUE HACE
--   1. Agrega `repuesto_insumo.cantidad_maxima` (NUMERIC(12,3), NULLABLE).
--      NULL = sin tope (el item se puede consumir sin limite en una orden).
--
-- POR QUE ES UN TOPE POR ITEM Y NO POR categoria
-- La categoria (`tipo`) no alcanza para expresar la regla: la categoria OTROS
-- agrupa neumaticos (tope 4) y paragolpes (tope 1) juntos, asi que una misma
-- categoria tendria que exigir dos topes distintos. El tope va colgado del
-- item concreto, que es el unico lugar donde el numero es correcto.
--
-- POR QUE NUMERIC(12,3) Y NO INTEGER
-- El tope se compara contra la suma de `consumo.cantidad`, que se almacena como
-- NUMERIC(12,3). Usar el mismo tipo evita sorpresas al comparar/redondear.
--
-- POR QUE NULLABLE
-- Los items que ya existen quedan sin tope (NULL), que es exactamente el estado
-- anterior a esta migracion: la regla solo aplica a los items que la configuren.
-- No hay backfill a proposito.
--
-- FUENTE DE VERDAD
-- backend/lib/supabase/types.ts (RepuestoInsumoRow) y
-- backend/lib/services/servicio.service.ts (asegurarTopeCantidad).
--
-- COMO SE APLICA: a mano en el SQL Editor de Supabase (este proyecto no tiene
-- CLI de migraciones), igual que el resto.
-- =============================================================================

ALTER TABLE repuesto_insumo
  ADD COLUMN IF NOT EXISTS cantidad_maxima NUMERIC(12,3);

COMMENT ON COLUMN repuesto_insumo.cantidad_maxima IS
  'Tope maximo de cantidad por orden de servicio (suma de todas sus lineas de consumo). NULL = sin tope.';

-- ---------------------------------------------------------------------------
-- VERIFICACION (debe devolver la fila con la columna nueva)
-- ---------------------------------------------------------------------------
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'repuesto_insumo'
  AND column_name = 'cantidad_maxima';
