-- 0007_color_vehiculo_catalogo.sql
-- =============================================================================
-- `color` de `vehiculo` pasa de TEXTO LIBRE a CATÁLOGO CERRADO.
--
-- POR QUÉ EXISTE
-- El color se validaba sólo por longitud (2 a 50 caracteres), así que cualquier
-- texto entraba: `safafafa` es tan "sólo letras" como `Turquesa`, y NINGÚN regex
-- puede distinguirlos. Además el texto libre ensuciaba el dato: en producción
-- convivían `Gris` y `rojo` (minúscula). Un catálogo cerrado rechaza la basura Y
-- vuelve el color agrupable/filtrable ("mostrame todos los rojos").
--
-- QUÉ HACE
--   1. Diagnóstico: lista los colores que NO están en el catálogo.
--   2. Normalización: mapea los existentes a su valor canónico (ignorando
--      mayúsculas, espacios de borde y caracteres invisibles como NBSP/tab;
--      resuelve `rojo` -> `Rojo`).
--   3. Verificación: repetir el diagnóstico; debe dar 0 filas.
--   4. CHECK constraint: `color IS NULL OR color = ANY (<catálogo>)`.
--
-- POR QUÉ SE PERMITE `color IS NULL`
-- La columna es NULLABLE y el backend exige color en el alta (zod enum), así que
-- por API siempre llega un valor del catálogo. Un NULL sólo puede entrar por SQL
-- directo o un dump viejo; se permite para no romper filas legacy. Lo que SÍ
-- queda prohibido es el texto arbitrario.
--
-- FUENTE DE VERDAD DEL CATÁLOGO
-- backend/lib/validations/vehiculo.validation.ts -> COLORES_VEHICULO.
-- Las opciones de los <select> del frontend y esta lista DEBEN coincidir; lo
-- verifica tests/Unit/validations/color-catalog.test.ts. Si cambiás uno, cambiá los tres.
--
-- IDEMPOTENTE: el DROP CONSTRAINT IF EXISTS + ADD CONSTRAINT se puede repetir.
-- CÓMO SE APLICA: a mano en el SQL Editor de Supabase (este proyecto no tiene
-- CLI de migraciones), igual que el resto.
--
-- ⚠️ IMPORTANTE — CORRÉ LOS PASOS POR SEPARADO, NO TODO JUNTO:
-- El SQL Editor de Supabase ejecuta todo lo pegado en UNA sola transacción.
-- Si el PASO 4 (ADD CONSTRAINT) falla, se revierte TODO, incluida la
-- normalización del PASO 2 — y vas a ver la fila vieja otra vez, como si el
-- UPDATE no hubiera hecho nada. Corré PASO 2 y PASO 4 en ejecuciones
-- separadas: así la normalización queda firme y, si el CHECK falla, el error
-- es real y no un fantasma del rollback.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- PASO 1 — DIAGNÓSTICO (correr primero; NO modifica nada)
-- ---------------------------------------------------------------------------
SELECT id, placa, color
FROM vehiculo
WHERE color IS NOT NULL
  AND color <> ALL (ARRAY[
    'Blanco', 'Blanco perlado', 'Negro', 'Gris', 'Gris oscuro', 'Gris claro',
    'Plata', 'Rojo', 'Rojo oscuro', 'Azul', 'Azul oscuro', 'Azul claro',
    'Verde', 'Verde oscuro', 'Amarillo', 'Naranja', 'Beige', 'Marrón',
    'Dorado', 'Champagne', 'Vinotinto', 'Morado', 'Rosa', 'Bronce', 'Turquesa'
  ])
ORDER BY color;

-- ---------------------------------------------------------------------------
-- PASO 2 — NORMALIZACIÓN (mapea variantes a su valor canónico)
-- ---------------------------------------------------------------------------
-- Sólo toca valores que, ignorando mayúsculas, espacios de borde e invisibles
-- (NBSP/tab), coinciden con un color del catálogo. Lo que NO coincida queda
-- igual y lo decidís a mano (lo muestra el PASO 1 y el PASO 4 falla si sigue ahí).
BEGIN;

UPDATE vehiculo AS v
SET color = c.canonico
FROM (VALUES
  ('blanco',        'Blanco'),
  ('blanco perlado','Blanco perlado'),
  ('negro',         'Negro'),
  ('gris',          'Gris'),
  ('gris oscuro',   'Gris oscuro'),
  ('gris claro',    'Gris claro'),
  ('plata',         'Plata'),
  ('rojo',          'Rojo'),
  ('rojo oscuro',   'Rojo oscuro'),
  ('azul',          'Azul'),
  ('azul oscuro',   'Azul oscuro'),
  ('azul claro',    'Azul claro'),
  ('verde',         'Verde'),
  ('verde oscuro',  'Verde oscuro'),
  ('amarillo',      'Amarillo'),
  ('naranja',       'Naranja'),
  ('beige',         'Beige'),
  ('marrón',        'Marrón'),
  ('marron',        'Marrón'),
  ('dorado',        'Dorado'),
  ('champagne',     'Champagne'),
  ('vinotinto',     'Vinotinto'),
  ('morado',        'Morado'),
  ('rosa',          'Rosa'),
  ('bronce',        'Bronce'),
  ('turquesa',      'Turquesa')
) AS c(clave, canonico)
WHERE lower(
        btrim(translate(v.color, chr(160) || chr(9) || chr(10) || chr(13), '    '))
      ) = c.clave;

COMMIT;

-- ---------------------------------------------------------------------------
-- PASO 3 — VERIFICACIÓN (volvé a correr el PASO 1: debe devolver 0 filas)
-- ---------------------------------------------------------------------------
-- Si quedan filas, asignales a mano un color canónico del catálogo ANTES del
-- PASO 4 (el ADD CONSTRAINT falla si el CHECK no se cumple).

-- ---------------------------------------------------------------------------
-- PASO 4 — CHECK constraint (conjunto cerrado)
-- ---------------------------------------------------------------------------
ALTER TABLE vehiculo DROP CONSTRAINT IF EXISTS vehiculo_color_chk;

ALTER TABLE vehiculo
  ADD CONSTRAINT vehiculo_color_chk
  CHECK (
    color IS NULL
    OR color = ANY (ARRAY[
      'Blanco', 'Blanco perlado', 'Negro', 'Gris', 'Gris oscuro', 'Gris claro',
      'Plata', 'Rojo', 'Rojo oscuro', 'Azul', 'Azul oscuro', 'Azul claro',
      'Verde', 'Verde oscuro', 'Amarillo', 'Naranja', 'Beige', 'Marrón',
      'Dorado', 'Champagne', 'Vinotinto', 'Morado', 'Rosa', 'Bronce', 'Turquesa'
    ])
  );
