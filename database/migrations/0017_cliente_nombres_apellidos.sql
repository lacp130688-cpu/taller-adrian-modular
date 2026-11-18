-- 0017_cliente_nombres_apellidos.sql
-- =============================================================================
-- Normaliza el nombre del cliente: separa `nombres` y `apellidos`.
--
-- POR QUE EXISTE
-- `cliente.nombre` guardaba nombres y apellidos juntos. El registro exige
-- (regla de uso en Bolivia, normalizada) 1 a 3 nombres y 1 a 2 apellidos.
-- Esta migracion separa campos y mantiene `nombre` sincronizado por
-- compatibilidad.
--
-- ESTRATEGIA
--   1. Agrega `nombres`/`apellidos` NULLABLE.
--   2. Backfill best-effort desde `nombre` (heuristico, SIEMPRE dentro de
--      los limites 1-3 / 1-2 para no violar CHECKs). Casos ambiguos requieren
--      revision manual (ver diagnostico).
--   3. Trigger mantiene `nombre` = `nombres || ' ' || apellidos`.
--   4. CHECKs de formato (1-3 / 1-2 tokens) cuando el campo tiene valor.
--
-- IMPORTANTE
-- - Corre PASO 1 (diagnostico) antes de endurecer.
-- - El split es heuristico: en nombres con 3+ palabras puede haber ambiguedad
--   entre nombres compuestos y apellidos compuestos. Revisa y corrige.
-- - Si tuviste un intento parcial con error 23514, ejecuta la RECUPERACION
--   indicada abajo y luego continua.
-- =============================================================================

-- RECUPERACION (solo si un intento parcial dejo constraints/valores malos)
-- ALTER TABLE cliente DROP CONSTRAINT IF EXISTS cliente_apellidos_formato_chk;
-- ALTER TABLE cliente DROP CONSTRAINT IF EXISTS cliente_nombres_formato_chk;
-- UPDATE cliente SET nombres = NULL, apellidos = NULL; -- fuerza re-backfill
-- (luego corre PASO 3 y PASO 5 de nuevo)

-- PASO 1 - DIAGNOSTICO
-- SELECT id, nombre, cardinality(regexp_split_to_array(btrim(nombre), '\s+')) AS palabras
-- FROM cliente ORDER BY palabras DESC, id;

-- PASO 2 - COLUMNAS
ALTER TABLE cliente ADD COLUMN IF NOT EXISTS nombres TEXT;
ALTER TABLE cliente ADD COLUMN IF NOT EXISTS apellidos TEXT;
COMMENT ON COLUMN cliente.nombres IS 'Nombres de pila (1 a 3 palabras). Normalizado desde 0017.';
COMMENT ON COLUMN cliente.apellidos IS 'Apellidos (1 a 2 palabras). Normalizado desde 0017.';

-- PASO 3 - BACKFILL BEST-EFFORT (constraint-safe: max 3 nombres, max 2 apellidos)
-- Heuristica:
--   2 palabras  -> 1 nombre, 1 apellido
--   3 palabras  -> 1 nombre, 2 apellidos
--   4 palabras  -> 2 nombres, 2 apellidos
--   5+ palabras -> 3 nombres, 2 apellidos (toma los 2 ultimos tokens como apellidos)
WITH norm AS (
  SELECT id, btrim(regexp_replace(nombre, '\s+', ' ', 'g')) AS full,
         regexp_split_to_array(btrim(regexp_replace(nombre, '\s+', ' ', 'g')), '\s+') AS parts
  FROM cliente
  WHERE (nombres IS NULL OR btrim(nombres) = '' OR apellidos IS NULL OR btrim(apellidos) = '')
    AND nombre IS NOT NULL AND btrim(nombre) <> ''
)
UPDATE cliente c
SET
  nombres = CASE
    WHEN cardinality(n.parts) <= 2 THEN n.parts[1]
    WHEN cardinality(n.parts) = 3 THEN n.parts[1]
    WHEN cardinality(n.parts) = 4 THEN n.parts[1] || ' ' || n.parts[2]
    ELSE n.parts[1] || ' ' || n.parts[2] || ' ' || n.parts[3]
  END,
  apellidos = CASE
    WHEN cardinality(n.parts) <= 1 THEN NULL
    WHEN cardinality(n.parts) = 2 THEN n.parts[2]
    WHEN cardinality(n.parts) = 3 THEN n.parts[2] || ' ' || n.parts[3]
    ELSE n.parts[cardinality(n.parts)-1] || ' ' || n.parts[cardinality(n.parts)]
  END
FROM norm n
WHERE c.id = n.id AND cardinality(n.parts) >= 2;

-- Filas con 1 sola palabra (no se inventan apellidos): corregir manualmente.
-- SELECT id, nombre, nombres, apellidos FROM cliente WHERE apellidos IS NULL OR btrim(apellidos)='';

-- PASO 4 - TRIGGER: sincroniza nombre completo (compatibilidad)
CREATE OR REPLACE FUNCTION cliente_sync_nombre_completo()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  parts text[];
  n int;
BEGIN
  IF NEW.nombres IS NOT NULL AND btrim(NEW.nombres) <> ''
     AND NEW.apellidos IS NOT NULL AND btrim(NEW.apellidos) <> '' THEN
    NEW.nombres := btrim(regexp_replace(NEW.nombres, '\s+', ' ', 'g'));
    NEW.apellidos := btrim(regexp_replace(NEW.apellidos, '\s+', ' ', 'g'));
    NEW.nombre := NEW.nombres || ' ' || NEW.apellidos;
  ELSIF NEW.nombre IS NOT NULL AND btrim(NEW.nombre) <> ''
        AND (NEW.nombres IS NULL OR btrim(NEW.nombres) = '' OR NEW.apellidos IS NULL OR btrim(NEW.apellidos) = '') THEN
    NEW.nombre := btrim(regexp_replace(NEW.nombre, '\s+', ' ', 'g'));
    parts := regexp_split_to_array(NEW.nombre, '\s+');
    n := cardinality(parts);
    IF n >= 2 THEN
      IF n = 2 THEN
        NEW.nombres := COALESCE(NULLIF(btrim(NEW.nombres), ''), parts[1]);
        NEW.apellidos := COALESCE(NULLIF(btrim(NEW.apellidos), ''), parts[2]);
      ELSIF n = 3 THEN
        NEW.nombres := COALESCE(NULLIF(btrim(NEW.nombres), ''), parts[1]);
        NEW.apellidos := COALESCE(NULLIF(btrim(NEW.apellidos), ''), parts[2] || ' ' || parts[3]);
      ELSIF n = 4 THEN
        NEW.nombres := COALESCE(NULLIF(btrim(NEW.nombres), ''), parts[1] || ' ' || parts[2]);
        NEW.apellidos := COALESCE(NULLIF(btrim(NEW.apellidos), ''), parts[3] || ' ' || parts[4]);
      ELSE
        NEW.nombres := COALESCE(NULLIF(btrim(NEW.nombres), ''), parts[1] || ' ' || parts[2] || ' ' || parts[3]);
        NEW.apellidos := COALESCE(NULLIF(btrim(NEW.apellidos), ''), parts[n-1] || ' ' || parts[n]);
      END IF;
      NEW.nombre := btrim(NEW.nombres) || ' ' || btrim(NEW.apellidos);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS cliente_sync_nombre_completo_trg ON cliente;
CREATE TRIGGER cliente_sync_nombre_completo_trg
BEFORE INSERT OR UPDATE OF nombre, nombres, apellidos ON cliente
FOR EACH ROW
EXECUTE FUNCTION cliente_sync_nombre_completo();

-- PASO 5 - CHECKs (red de seguridad)
ALTER TABLE cliente DROP CONSTRAINT IF EXISTS cliente_nombres_formato_chk;
ALTER TABLE cliente ADD CONSTRAINT cliente_nombres_formato_chk
  CHECK (
    nombres IS NULL OR (
      btrim(nombres) <> '' AND
      cardinality(regexp_split_to_array(btrim(nombres), '\s+')) BETWEEN 1 AND 3
    )
  );

ALTER TABLE cliente DROP CONSTRAINT IF EXISTS cliente_apellidos_formato_chk;
ALTER TABLE cliente ADD CONSTRAINT cliente_apellidos_formato_chk
  CHECK (
    apellidos IS NULL OR (
      btrim(apellidos) <> '' AND
      cardinality(regexp_split_to_array(btrim(apellidos), '\s+')) BETWEEN 1 AND 2
    )
  );

-- PASO 6 (OPCIONAL) - NOT NULL tras validar/corregir datos
-- SELECT id, nombre, nombres, apellidos FROM cliente
-- WHERE nombres IS NULL OR apellidos IS NULL OR btrim(nombres)='' OR btrim(apellidos)='';
-- ALTER TABLE cliente ALTER COLUMN nombres SET NOT NULL;
-- ALTER TABLE cliente ALTER COLUMN apellidos SET NOT NULL;
