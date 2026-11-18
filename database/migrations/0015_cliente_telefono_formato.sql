-- 0015_cliente_telefono_formato.sql
-- =============================================================================
-- El telefono de un cliente son 8 DIGITOS, siempre, en todo el sistema.
--
-- POR QUE EXISTE
-- La regla de 8 digitos (5, 6 o 7 al principio) se valido SOLO en la capa de
-- aplicacion: `cliente.validation.ts`, `auth/register` y `auth/bootstrap-admin`
-- usan `TELEFONO_REGEX`, y el frontend la replica en el `pattern` del input y
-- en su guarda de JS. El problema es el MISMO que resolvio 0013 para el
-- correo: la base era la UNICA capa sin la regla.
--
-- La tabla `cliente` es TEXT libre, asi que un INSERT directo (el SQL Editor,
-- un script, un `pg_dump` restaurado, una migracion futura) puede dejar un
-- telefono de 6 digitos, con espacios, o con el prefijo del pais, y el sistema
-- lo acepta sin decir nada. Despues ese cliente no se puede llamar, y la
-- agenda muestra un numero que no existe.
--
-- Este CHECK convierte la regla en una GARANTIA de la base, que es el unico
-- lugar del que nadie puede escapar.
--
-- NOTA: `cliente` guarda TANTO los clientes COMO al administrador del taller
-- (el bootstrap inserta en la misma tabla y el rol vive en `auth.users`), asi
-- que este CHECK cubre a los dos sin una restriccion duplicada.
--
-- POR QUE UN `CHECK` Y NO UN `UNIQUE` NI UN REGISTRO DE TIPOS
--   - Es una RESTRICCION de dominio, no una clave: el telefono NO identifica
--     a nadie (dos personas pueden compartir un numero, y una empresa puede
--     tener uno solo para varias entradas).
--   - No se puede poner un tipo dominio en Postgres, y un `CHECK` con
--     `~` (regex POSIX) es la forma estandar de expresar "este texto tiene
--     esta forma".
--   - `NOT NULL` NO se agrega: el telefono sigue siendo OPCIONAL. La regla es
--     sobre el FORMATO, no sobre la obligatoriedad. Un cliente sin telefono es
--     valido; un cliente con un telefono de 7 digitos no.
--
-- ERROR ESPERADO: si alguien inserta un telefono invalido, Postgres devuelve
-- `23514` (violacion de check). No hay mensaje en espanol para eso: es la red
-- de seguridad, y la aplicacion ya rechaza el dato antes de llegar aqui con
-- un mensaje que el usuario entiende.
--
-- COMO SE APLICA: a mano en el SQL Editor de Supabase. CORRE LOS PASOS POR
-- SEPARADO: todo lo pegado se ejecuta en UNA transaccion y un fallo al final
-- revierte todo lo anterior.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- PASO 1 - DIAGNOSTICO (correr ANTES del CHECK)
-- ---------------------------------------------------------------------------
-- Si esta consulta devuelve filas, el CHECK del PASO 2 va a FALLAR. Hay que
-- decidir que hacer con cada telefono: lo correcto es CORREGIRLO (el cliente
-- lo lee en el mostrador), no inventar un numero.
SELECT id, nombre, telefono
FROM cliente
WHERE telefono IS NOT NULL
  AND telefono !~ '^[567][0-9]{7}$'
ORDER BY id;

-- ---------------------------------------------------------------------------
-- PASO 2 - RESTRICCION DE FORMATO
-- ---------------------------------------------------------------------------
-- `telefono IS NULL OR ...` se escribe explicito aunque un CHECK con NULL ya
-- pase: deja la intencion a la vista de quien lea la migracion en dos anos.
ALTER TABLE cliente
  DROP CONSTRAINT IF EXISTS cliente_telefono_formato_chk;

ALTER TABLE cliente
  ADD CONSTRAINT cliente_telefono_formato_chk
  CHECK (telefono IS NULL OR telefono ~ '^[567][0-9]{7}$');

-- ---------------------------------------------------------------------------
-- PASO 3 - VERIFICACION (la consulta del PASO 1 tiene que dar 0 filas)
-- ---------------------------------------------------------------------------
SELECT conname, pg_get_constraintdef(oid) AS definicion
FROM pg_constraint
WHERE conrelid = 'cliente'::regclass
  AND conname = 'cliente_telefono_formato_chk';

-- ---------------------------------------------------------------------------
-- PASO 4 - PRUEBA DE FUEGO (opcional; debe FALLAR con 23514)
-- ---------------------------------------------------------------------------
-- Corre esto solo si queres comprobar que la restriccion quedo activa. El
-- INSERT debe terminar en error de check. Despues NO commitees nada.
-- INSERT INTO cliente (nombre, telefono)
-- VALUES ('Prueba Telefono Corto', '12345');
