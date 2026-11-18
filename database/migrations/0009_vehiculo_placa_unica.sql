-- 0009_vehiculo_placa_unica.sql
-- =============================================================================
-- La placa de un vehiculo es UNICA, ahora tambien en la base de datos.
--
-- POR QUE EXISTE
-- La unicidad de `placa` se validaba SOLO en la capa de aplicacion
-- (`vehiculo.service.ts`: un lookup `ilike` antes del alta) para poder responder
-- un mensaje de negocio en espanol en lugar de un `23505` de Postgres. El
-- problema es que la base era la UNICA capa sin la regla: dos altas simultaneas
-- pasaban ambas el chequeo previo y la segunda fila entraba igual, dejando dos
-- vehiculos con la misma placa que despues nadie podia distinguir.
--
-- NOTA HISTORICA: `0001_capacidades_extendidas.sql` documenta esa decision
-- ("la unicidad se valida en el backend"), y a la vez el README y el docstring
-- de `VehiculoService` YA afirmaban que existia un UNIQUE. La afirmacion era
-- correcta en la intencion y falsa en el DDL. Esta migracion la vuelve cierta.
-- El chequeo de la aplicacion SE MANTIENE: es el que produce el mensaje en
-- espanol; el indice es la red de seguridad ante la carrera.
--
-- POR QUE UN INDICE POR EXPRESION Y NO UN `UNIQUE (placa)`
--   1. CASE-INSENSITIVE: la aplicacion busca con `ilike`, asi que ya trata
--      "ABC123" y "abc123" como la misma placa. Un UNIQUE simple los aceptaria
--      como distintos y dejaria pasar el duplicado por mayusculas.
--   2. ESPACIOS INVISIBLES: `btrim` NO recorta NBSP (chr 160), tab, LF ni CR,
--      asi que un valor copiado y pegado puede traerlos al borde y verse
--      identico al ojo. `translate` los convierte en espacio normal para que el
--      `btrim` los saque. ORDEN IMPORTANTE: translate PRIMERO, btrim DESPUES;
--      al reves, los espacios recien convertidos quedarian sin recortar.
--   3. NULOS: `placa` es NOT NULL, asi que no hay caso especial de nulos.
--
-- El espacio INTERNO no se normaliza a proposito: "ABC 123" y "ABC123" son
-- placas distintas, y colapsarlas seria inventar datos.
--
-- OJO: este indice es una RESTRICCION, no un indice de rendimiento. El lookup
-- `ilike` de la aplicacion no lo puede usar (no hay `pg_trgm`) y no hace falta:
-- la tabla es chica y el lookup ya filtra por placa.
--
-- ERROR ESPERADO EN LA APP: si la carrera ocurre igual, Postgres devuelve
-- `23505`, que `error-handler.ts` mapea a un 409 generico. El mensaje amable en
-- espanol lo sigue dando el chequeo previo en el caso normal.
--
-- COMO SE APLICA: a mano en el SQL Editor de Supabase. CORRE LOS PASOS POR
-- SEPARADO: todo lo pegado se ejecuta en UNA transaccion y un fallo al final
-- revierte todo lo anterior.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- PASO 1 - DIAGNOSTICO (correr ANTES del indice)
-- ---------------------------------------------------------------------------
-- Si esta consulta devuelve filas, el indice del PASO 2 va a FALLAR. Hay que
-- decidir que hacer con cada grupo: lo correcto suele ser corregir la placa mal
-- tipeada, NO borrar el vehiculo (arrastraria sus citas y ordenes).
SELECT upper(btrim(translate(placa, chr(160) || chr(9) || chr(10) || chr(13), '    '))) AS placa_normalizada,
       count(*) AS cantidad,
       array_agg(id ORDER BY id) AS ids,
       array_agg(placa ORDER BY id) AS placas
FROM vehiculo
GROUP BY 1
HAVING count(*) > 1
ORDER BY 2 DESC, 1;

-- ---------------------------------------------------------------------------
-- PASO 2 - INDICE UNICO POR EXPRESION
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS vehiculo_placa_unica_uidx
  ON vehiculo (upper(btrim(translate(placa, chr(160) || chr(9) || chr(10) || chr(13), '    '))));

-- ---------------------------------------------------------------------------
-- PASO 3 - VERIFICACION (debe devolver una fila)
-- ---------------------------------------------------------------------------
SELECT indexname, indexdef
FROM pg_indexes
WHERE tablename = 'vehiculo'
  AND indexname = 'vehiculo_placa_unica_uidx';

-- ---------------------------------------------------------------------------
-- PASO 4 - PRUEBA DE FUEGO (opcional; debe FALLAR con 23505)
-- ---------------------------------------------------------------------------
-- Corre esto solo si queres comprobar que la restriccion quedo activa: el
-- INSERT debe terminar en error de unicidad. Despues NO commitees nada.
-- (Ajusta la placa por una que ya exista.)
-- INSERT INTO vehiculo (id_cliente, placa, marca, modelo, anio)
-- VALUES (1, 'ABC123', 'Test', 'Test', 2020);
