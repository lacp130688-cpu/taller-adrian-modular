-- 0018_repuesto_precios_validos.sql
-- =============================================================================
-- El precio de compra y el precio de venta de un repuesto tienen una relacion
-- FIJA: 1 <= precio_compra < precio_venta.
--
-- POR QUE EXISTE
-- La regla se valida en tres capas de aplicacion: el schema Zod
-- (`lib/validations/repuesto.validation.ts`), el service que compara contra la
-- fila guardada (`lib/services/repuesto.service.ts`) y el formulario del panel.
-- Ninguna de las tres ve un INSERT directo: el SQL Editor, un script de
-- mantenimiento, un `pg_dump` restaurado o una migracion futura pueden dejar
-- `precio_compra = 0`, `precio_compra = precio_venta` o `precio_compra` mayor
-- que `precio_venta`. Esos datos rompen el margen y el costo calculado.
--
-- Este CHECK convierte la regla en una GARANTIA de la base, que es el unico
-- lugar del que nadie puede escapar. La API sigue siendo la PUERTA ESTRICTA:
-- devuelve el mensaje en espanol que el usuario entiende; la base es la RED.
--
-- POR QUE UN `CHECK`
--   - Es una restriccion de dominio entre dos columnas de la MISMA fila; no es
--     una clave (el par de precios no identifica a nadie) ni un tipo dominio.
--   - Postgres evalua `CHECK` en cada INSERT y UPDATE, sin triggers ni codigo.
--   - `NOT NULL` se expresa dentro del propio CHECK para cubrir el caso de un
--     precio ausente, que tambien es invalido para el negocio.
--
-- ORDEN DE EJECUCION: correr el PASO 1. Si devuelve filas, NO sigas: primero
-- hay que corregir esos precios a mano (la restriccion rechaza la tabla entera
-- si algun dato existente la viola).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- PASO 1 - DIAGNOSTICO (tiene que devolver 0 filas)
-- ---------------------------------------------------------------------------
-- SELECT id, nombre, precio_compra, precio_venta
-- FROM repuesto_insumo
-- WHERE precio_compra IS NULL
--    OR precio_venta IS NULL
--    OR precio_compra < 1
--    OR precio_compra >= precio_venta;

-- ---------------------------------------------------------------------------
-- PASO 2 - RESTRICCION
-- ---------------------------------------------------------------------------
-- El `DROP ... IF EXISTS` hace que el bloque se pueda volver a correr sin que
-- Postgres se queje de que la restriccion ya existe.
ALTER TABLE repuesto_insumo DROP CONSTRAINT IF EXISTS repuesto_insumo_precios_validos_chk;

ALTER TABLE repuesto_insumo ADD CONSTRAINT repuesto_insumo_precios_validos_chk
  CHECK (
    precio_compra IS NOT NULL
    AND precio_venta IS NOT NULL
    AND precio_compra >= 1
    AND precio_compra < precio_venta
  );

-- ---------------------------------------------------------------------------
-- PASO 3 - VERIFICACION
-- ---------------------------------------------------------------------------
-- SELECT conname, pg_get_constraintdef(oid) AS definicion
-- FROM pg_constraint
-- WHERE conrelid = 'repuesto_insumo'::regclass
--   AND conname = 'repuesto_insumo_precios_validos_chk';

-- ---------------------------------------------------------------------------
-- PASO 4 - PRUEBA DE FUEGO (opcional; cada INSERT debe FALLAR con 23514)
-- ---------------------------------------------------------------------------
-- INSERT INTO repuesto_insumo (nombre, tipo, stock_minimo, precio_compra, precio_venta)
-- VALUES ('Prueba precio igual', 'FILTROS', 1, 50, 50);
--
-- INSERT INTO repuesto_insumo (nombre, tipo, stock_minimo, precio_compra, precio_venta)
-- VALUES ('Prueba precio cero', 'FILTROS', 1, 0, 50);
