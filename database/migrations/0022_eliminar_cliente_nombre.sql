-- 0022_eliminar_cliente_nombre.sql
-- =============================================================================
-- Elimina la columna derivada `cliente.nombre`.
--
-- POR QUE EXISTE
-- La migracion 0017 separo `nombre` en `nombres` + `apellidos` y dejo `nombre`
-- como un espejo sincronizado por trigger, solo para compatibilidad. Hoy la
-- aplicacion ya NO lee ni escribe esa columna: los campos atomicos son la unica
-- fuente de verdad y el nombre completo se compone en la frontera de respuesta
-- con `nombreCompletoPersona` (backend) / `ReglasTaller.nombreCompleto` (navegador).
-- Mantener la columna duplica el dato y permite que dos escrituras distintas
-- dejen valores distintos en el mismo cliente.
--
-- NO APLICAR TODAVIA - BLOQUEO
-- Antes de ejecutar esta migracion HAY que actualizar estos DOS archivos, que
-- todavia leen `cliente.nombre` y se romperian al caerse la columna:
--   1. database/functions/generar-recibo/index.ts
--      (lee `cliente.nombre` para el encabezado del recibo; debe componer el
--       nombre con `nombres` + `apellidos`).
--   2. database/scripts/diagnostico_uniformidad_historial.sql
--      (selecciona `c.nombre` en el diagnostico; debe seleccionar
--       `nombres, apellidos`).
-- ADVERTENCIA DE ENTORNO: staging y produccion comparten el proyecto de
-- Supabase `mbcqqfcctvjadbgvnisv.supabase.co`. No correr SQL de prueba en
-- "staging": cualquier cambio aqui afecta tambien a produccion.
--
-- COMO SE APLICA: a mano en el SQL Editor de Supabase, corriendo LOS PASOS POR
-- SEPARADO. Todo lo pegado se ejecuta en una sola transaccion y un fallo al
-- final revertiria lo anterior.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- PASO 0 - DIAGNOSTICO (correr ANTES de tocar nada)
-- ---------------------------------------------------------------------------
-- La columna se puede eliminar sin perdida de informacion SOLO si cada fila ya
-- tiene `nombres` y `apellidos` completos. El backfill de 0017 fue heuristico:
-- las filas con una sola palabra quedaron sin apellido. Revisar y corregir esas
-- filas ANTES de seguir.
--
-- SELECT id, nombre, nombres, apellidos
-- FROM cliente
-- WHERE nombres IS NULL OR apellidos IS NULL
--    OR btrim(nombres) = '' OR btrim(apellidos) = ''
-- ORDER BY id;
--
-- Si aparecen filas, completarlas a mano, por ejemplo:
-- UPDATE cliente SET nombres = 'Ana', apellidos = 'Perez' WHERE id = <id>;
-- Repetir el SELECT hasta que devuelva 0 filas.

-- ---------------------------------------------------------------------------
-- PASO 1 - TRIGGER Y FUNCION DE SINCRONIZACION
-- ---------------------------------------------------------------------------
-- El trigger escribia en `nombre` en cada INSERT/UPDATE de los campos atomicos.
-- Sin la columna no tiene sentido y ademas impediria el DROP por dependencia.
DROP TRIGGER IF EXISTS cliente_sync_nombre_completo_trg ON cliente;
DROP FUNCTION IF EXISTS cliente_sync_nombre_completo();

-- ---------------------------------------------------------------------------
-- PASO 2 - RESTRICCION DE FORMATO DE LA COLUMNA DERIVADA
-- ---------------------------------------------------------------------------
-- Creada por 0016. Sin la columna, el CHECK no puede quedar colgando.
ALTER TABLE cliente DROP CONSTRAINT IF EXISTS cliente_nombre_formato_chk;

-- ---------------------------------------------------------------------------
-- PASO 3 - ELIMINAR LA COLUMNA
-- ---------------------------------------------------------------------------
-- IF EXISTS hace que la migracion se pueda volver a correr sin error.
ALTER TABLE cliente DROP COLUMN IF EXISTS nombre;

-- ---------------------------------------------------------------------------
-- PASO 4 - ENDURECER LOS CAMPOS ATOMICOS (solo tras el PASO 0 en 0 filas)
-- ---------------------------------------------------------------------------
-- Opcional pero recomendado: una vez que `nombre` no existe, `nombres` y
-- `apellidos` son la unica fuente de verdad. Si el PASO 0 devolvio 0 filas,
-- se puede exigir que siempre esten presentes. Si quedaran filas sin completar,
-- este bloque fallaria con 23502: primero corregir los datos.
-- ALTER TABLE cliente ALTER COLUMN nombres SET NOT NULL;
-- ALTER TABLE cliente ALTER COLUMN apellidos SET NOT NULL;

-- ---------------------------------------------------------------------------
-- VERIFICACION
-- ---------------------------------------------------------------------------
-- La columna ya no debe aparecer:
-- SELECT column_name
-- FROM information_schema.columns
-- WHERE table_name = 'cliente' AND column_name = 'nombre';
--
-- El trigger y la funcion ya no deben existir:
-- SELECT tgname FROM pg_trigger
-- WHERE tgrelid = 'cliente'::regclass AND tgname = 'cliente_sync_nombre_completo_trg';
-- SELECT proname FROM pg_proc WHERE proname = 'cliente_sync_nombre_completo';
