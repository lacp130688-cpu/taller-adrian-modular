-- 0013_cliente_email_unico.sql
-- =============================================================================
-- El correo electronico de un cliente es UNICO, ahora tambien en la base de
-- datos.
--
-- POR QUE EXISTE
-- La unicidad de `cliente.email` se validaba SOLO en la capa de aplicacion
-- (`cliente.service.ts`: `asegurarEmailUnico`, un lookup `ilike` antes del
-- alta) para poder responder un mensaje de negocio en espanol en lugar de un
-- `23505` de Postgres. El problema es que la base era la UNICA capa sin la
-- regla: dos altas simultaneas pasaban ambas el chequeo previo y la segunda
-- fila entraba igual, dejando dos clientes con el mismo correo que despues
-- nadie podia distinguir.
--
-- Esto es el MISMO problema que resolvio `0009_vehiculo_placa_unica.sql` para
-- la placa, y por eso se aplica el mismo patron: la regla queda en la base
-- (arbitro) y el chequeo previo se MANTIENE (es el que produce el mensaje en
-- espanol; el indice es la red de seguridad ante la carrera).
--
-- NOTA HISTORICA: `0001_capacidades_extendidas.sql` documenta que "la unicidad
-- se valida en el backend", y a la vez el docstring de `ClienteService` ya
-- afirmaba que la base no la tenia. Esta migracion la vuelve cierta.
--
-- POR QUE UN INDICE POR EXPRESION Y NO UN `UNIQUE (email)`
--   1. CASE-INSENSITIVE: la aplicacion busca con `ilike`, asi que ya trata
--      "Ana@X.com" y "ana@x.com" como el mismo correo. Un UNIQUE simple los
--      aceptaria como distintos y dejaria pasar el duplicado por mayusculas.
--   2. ESPACIOS INVISIBLES: `btrim` NO recorta NBSP (chr 160), tab, LF ni CR,
--      asi que un valor copiado y pegado puede traerlos al borde y verse
--      identico al ojo. `translate` los convierte en espacio normal para que el
--      `btrim` los saque. ORDEN IMPORTANTE: translate PRIMERO, btrim DESPUES.
--   3. NULOS: `email` es NULLABLE y varios clientes pueden no tener correo,
--      asi que el indice es PARCIAL (`WHERE email IS NOT NULL`). Sin ese filtro
--      Postgres trataria todos los NULL como duplicados entre si y el indice
--      no podria ni siquiera crearse.
--
-- OJO: este indice es una RESTRICCION, no un indice de rendimiento. La tabla
-- es chica y el lookup `ilike` de la aplicacion ya filtra por correo.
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
-- decidir que hacer con cada grupo: lo correcto suele ser CORREGIR el correo
-- mal tipeado, NO borrar el cliente (arrastraria sus vehiculos e historial).
SELECT lower(btrim(translate(email, chr(160) || chr(9) || chr(10) || chr(13), '    '))) AS email_normalizado,
       count(*) AS cantidad,
       array_agg(id ORDER BY id) AS ids,
       array_agg(email ORDER BY id) AS emails
FROM cliente
WHERE email IS NOT NULL
GROUP BY 1
HAVING count(*) > 1
ORDER BY 2 DESC, 1;

-- ---------------------------------------------------------------------------
-- PASO 2 - INDICE UNICO POR EXPRESION
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS cliente_email_unico_uidx
  ON cliente (lower(btrim(translate(email, chr(160) || chr(9) || chr(10) || chr(13), '    '))))
  WHERE email IS NOT NULL;

-- ---------------------------------------------------------------------------
-- PASO 3 - VERIFICACION (debe devolver una fila)
-- ---------------------------------------------------------------------------
SELECT indexname, indexdef
FROM pg_indexes
WHERE tablename = 'cliente'
  AND indexname = 'cliente_email_unico_uidx';

-- ---------------------------------------------------------------------------
-- PASO 4 - PRUEBA DE FUEGO (opcional; debe FALLAR con 23505)
-- ---------------------------------------------------------------------------
-- Corre esto solo si queres comprobar que la restriccion quedo activa: el
-- INSERT debe terminar en error de unicidad. Despues NO commitees nada.
-- (Ajusta el correo por uno que ya exista.)
-- INSERT INTO cliente (nombre, telefono, email)
-- VALUES ('Prueba Duplicado', '71234567', 'luchex130688@gmail.com');
