-- 0008_cita_a_orden_servicio.sql
-- =============================================================================
-- La cita ATENDIDA pasa a generar AUTOMATICAMENTE su orden de servicio.
--
-- POR QUE EXISTE
-- Hasta ahora `cita_mecanica` y `servicio_mecanico` eran dos mundos sin ningun
-- vinculo. El mecanico atendia la cita (boton "Atender"), la cita quedaba en
-- estado ATENDIDA... y la orden de servicio habia que cargarla A MANO desde
-- "Nueva orden". El cliente veia su cita listada en el historial (bloque
-- "Citas") pero la seccion "Ordenes de servicio" seguia vacia para ese trabajo.
--
-- QUE HACE
--   1. Agrega `servicio_mecanico.id_cita` (FK -> cita_mecanica, NULLABLE).
--   2. Indice unico parcial sobre `id_cita`: UNA orden por cita.
--
-- POR QUE NULLABLE
-- Las ordenes cargadas a mano NO tienen cita de origen (el admin abre "Nueva
-- orden" y elige solo el vehiculo). Un NOT NULL obligaria a inventar una cita
-- para cada orden manual, que es exactamente lo contrario de lo que se quiere.
-- NULL = "orden cargada a mano"; con valor = "orden generada por esa cita".
--
-- POR QUE ON DELETE SET NULL (y no CASCADE)
-- La orden de servicio es el registro COMERCIAL del trabajo hecho (lo que se
-- cobro, los repuestos que se consumieron). Si el admin borra la cita, la orden
-- y su historial de costos deben SOBREVIVIR: solo se pierde el puntero a la
-- cita. CASCADE borraria trabajo y consumo ya facturado.
--
-- POR QUE INDICE UNICO PARCIAL (y no UNIQUE a secas)
-- Postgres ya permite muchos NULL en un UNIQUE, asi que un UNIQUE simple
-- tambien serviria; el indice PARCIAL lo hace explicito y documenta que la
-- unicidad aplica solo a las ordenes que vinieron de una cita. Ademas el
-- `IF NOT EXISTS` del indice es lo que vuelve el script idempotente (un
-- ADD CONSTRAINT no lo es sin un bloque DO).
--
-- FUENTE DE VERDAD
-- backend/lib/supabase/types.ts (ServicioMecanicoRow.id_cita) y
-- backend/lib/services/cita.service.ts (la creacion automatica).
--
-- COMO SE APLICA: a mano en el SQL Editor de Supabase (este proyecto no tiene
-- CLI de migraciones), igual que el resto.
--
-- IMPORTANTE - CORRE LOS PASOS POR SEPARADO: el SQL Editor ejecuta todo lo
-- pegado en UNA sola transaccion. Si el ultimo statement falla, se revierte
-- TODO y parece que los anteriores "no hicieron nada".
-- =============================================================================

-- ---------------------------------------------------------------------------
-- PASO 1 - COLUMNA + FK
-- ---------------------------------------------------------------------------
ALTER TABLE servicio_mecanico
  ADD COLUMN IF NOT EXISTS id_cita BIGINT
  REFERENCES cita_mecanica(id) ON DELETE SET NULL;

COMMENT ON COLUMN servicio_mecanico.id_cita IS
  'Cita que origino esta orden. NULL = orden cargada a mano. ON DELETE SET NULL: borrar la cita no borra el trabajo facturado.';

-- ---------------------------------------------------------------------------
-- PASO 2 - UNA ORDEN POR CITA (indice unico parcial)
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS servicio_mecanico_id_cita_uidx
  ON servicio_mecanico (id_cita)
  WHERE id_cita IS NOT NULL;

-- ---------------------------------------------------------------------------
-- PASO 3 - VERIFICACION (debe devolver una fila)
-- ---------------------------------------------------------------------------
SELECT indexname, indexdef
FROM pg_indexes
WHERE tablename = 'servicio_mecanico'
  AND indexname = 'servicio_mecanico_id_cita_uidx';

-- ---------------------------------------------------------------------------
-- PASO 4 (OPCIONAL, SOLO INFORMATIVO) - citas ATENDIDAS sin orden generada
-- ---------------------------------------------------------------------------
-- Las citas atendidas ANTES de esta migracion no tienen orden. NO se
-- backfillean automaticamente a proposito: generar ordenes en masa podria
-- DUPLICAR trabajos que el taller ya cargo a mano. Revisa la lista y, si
-- queres, crea las que falten desde "Nueva orden".
SELECT c.id, c.fecha, c.hora, c.descripcion
FROM cita_mecanica AS c
WHERE c.estado = 'ATENDIDA'
  AND NOT EXISTS (
    SELECT 1 FROM servicio_mecanico AS s WHERE s.id_cita = c.id
  )
ORDER BY c.fecha DESC, c.hora DESC;
