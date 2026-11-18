-- 0014_normalizar_marca_vehiculo.sql
-- =============================================================================
-- `marca` de `vehiculo` pasa de TEXTO LIBRE a CATALOGO SUGERIDO (con escape).
--
-- POR QUE EXISTE
-- La marca se escribia como texto libre, asi que el mismo auto entraba de
-- tres formas distintas: `Chevrolet`, `chrysler`, `suzuki`. Una marca con
-- distinta capitalizacion rompe cualquier agrupacion por marca ("mostrame
-- todos los Suzuki") y ensucia el dato para siempre.
--
-- QUE HACE
--   1. Diagnostico: lista las marcas que NO son canonicas.
--   2. Normalizacion: mapea las existentes a su valor canonico (ignorando
--      mayusculas, espacios de borde y caracteres invisibles como NBSP/tab).
--   3. Verificacion: repetir el diagnostico; debe dar 0 filas.
--
-- POR QUE NO HAY CHECK CONSTRAINT (a diferencia del color, migracion 0007)
-- El owner puede SALIR del catalogo: el desplegable tiene una opcion "Otra
-- marca..." que revela un campo de texto libre. El catalogo es una
-- SUGESTION, no un vocabulario cerrado, asi que un CHECK que exigiera
-- pertenencia al catalogo prohibiria justamente el caso que el negocio
-- quiere permitir. Lo que SI queda garantizado:
--   - el backend canoniza toda marca conocida (`canonizarMarcaVehiculo` en
--     lib/validations/reglas.ts), de modo que `suzuki` -> `Suzuki`;
--   - el formato del texto libre lo valida el schema (longitud maxima).
--
-- FUENTE DE VERDAD DEL CATALOGO
-- backend/lib/validations/reglas.ts -> MARCAS_VEHICULO.
-- Las opciones de los <select> del frontend y esta lista DEBEN coincidir; lo
-- verifica tests/validations/marca-catalog.test.ts. Si cambias una, cambias
-- las tres.
--
-- IDEMPOTENTE: el UPDATE es idempotente (normalizar dos veces es lo mismo).
-- COMO SE APLICA: a mano en el SQL Editor de Supabase (este proyecto no tiene
-- CLI de migraciones), igual que el resto.
--
-- !! IMPORTANTE !! CORRE LOS PASOS POR SEPARADO, NO TODO JUNTO:
-- El SQL Editor de Supabase ejecuta todo lo pegado en UNA sola transaccion.
-- Si un paso falla, se revierte TODO. Corre cada paso por separado para que
-- la normalizacion quede firme.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- PASO 1 - DIAGNOSTICO (correr primero; NO modifica nada)
-- ---------------------------------------------------------------------------
SELECT id, placa, marca
FROM vehiculo
WHERE marca IS NOT NULL
  AND btrim(marca) <> ANY (ARRAY[
    'Toyota', 'Nissan', 'Suzuki', 'Chevrolet', 'Ford', 'Volkswagen', 'Kia',
    'Hyundai', 'Mitsubishi', 'Honda', 'Mazda', 'Renault', 'Peugeot',
    'Citroën', 'Fiat', 'Jeep', 'Dodge', 'Chrysler', 'Chery', 'JAC',
    'Changan', 'BMW', 'Mercedes-Benz', 'Audi', 'Volvo', 'Subaru', 'Isuzu',
    'Great Wall', 'BYD', 'Land Rover'
  ])
ORDER BY id;

-- Resultado esperado hoy: 2 filas (id 8 "chrysler", id 11 "suzuki").

-- ---------------------------------------------------------------------------
-- PASO 2 - NORMALIZACION (mapea variantes a su valor canonico)
-- ---------------------------------------------------------------------------
-- Solo toca valores que, ignorando mayusculas, espacios de borde e invisibles
-- (NBSP/tab), coinciden con una marca del catalogo. Lo que NO coincida queda
-- igual: es una marca fuera del catalogo y es legitima (el owner la escribio
-- con "Otra marca...").
BEGIN;

UPDATE vehiculo AS v
SET marca = c.canonico
FROM (VALUES
  ('toyota',        'Toyota'),
  ('nissan',        'Nissan'),
  ('suzuki',        'Suzuki'),
  ('chevrolet',     'Chevrolet'),
  ('ford',          'Ford'),
  ('volkswagen',    'Volkswagen'),
  ('kia',           'Kia'),
  ('hyundai',       'Hyundai'),
  ('mitsubishi',    'Mitsubishi'),
  ('honda',         'Honda'),
  ('mazda',         'Mazda'),
  ('renault',       'Renault'),
  ('peugeot',       'Peugeot'),
  ('citroën',       'Citroën'),
  ('citroen',       'Citroën'),
  ('fiat',          'Fiat'),
  ('jeep',          'Jeep'),
  ('dodge',         'Dodge'),
  ('chrysler',      'Chrysler'),
  ('chery',         'Chery'),
  ('jac',           'JAC'),
  ('changan',       'Changan'),
  ('bmw',           'BMW'),
  ('mercedes-benz', 'Mercedes-Benz'),
  ('mercedes benz', 'Mercedes-Benz'),
  ('audi',          'Audi'),
  ('volvo',         'Volvo'),
  ('subaru',        'Subaru'),
  ('isuzu',         'Isuzu'),
  ('great wall',    'Great Wall'),
  ('byd',           'BYD'),
  ('land rover',    'Land Rover'),
  ('landrover',     'Land Rover')
) AS c(clave, canonico)
WHERE lower(
        btrim(translate(v.marca, chr(160) || chr(9) || chr(10) || chr(13), '    '))
      ) = c.clave;

COMMIT;

-- ---------------------------------------------------------------------------
-- PASO 3 - VERIFICACION (volver a correr el PASO 1: debe devolver 0 filas)
-- ---------------------------------------------------------------------------
-- Si quedan filas, su marca NO esta en el catalogo. Eso NO es un error: es
-- una marca que el owner escribio con "Otra marca...". Asignala a mano solo
-- si queres Incorporarla al catalogo; en ese caso agregala TAMBIEN en
-- backend/lib/validations/reglas.ts (MARCAS_VEHICULO) y en los <select> del
-- frontend, o el test de catalogo fallara.
--
-- Verificacion puntual de los dos vehiculos corregidos:
--   SELECT id, placa, marca FROM vehiculo WHERE id IN (8, 11);
--   id | placa   | marca
--    8 | 2645-EDI | Chrysler
--   11 | 6458-URL | Suzuki
