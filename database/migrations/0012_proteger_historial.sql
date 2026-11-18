-- =============================================================================
-- 0012 - PROTEGER EL HISTORIAL: CASCADE -> RESTRICT EN LAS FKS DE PADRES
-- =============================================================================
--
-- QUE HACE
-- Cambia la accion de borrado de cuatro claves foraneas que hoy destruyen
-- historial en silencio:
--
--   vehiculo.id_cliente            cliente(id)    CASCADE -> RESTRICT
--   cita_mecanica.id_vehiculo      vehiculo(id)   CASCADE -> RESTRICT
--   servicio_mecanico.id_vehiculo  vehiculo(id)   CASCADE -> RESTRICT
--   comentario.id_cliente          cliente(id)    CASCADE -> RESTRICT
--
-- POR QUE
-- El backend implementa la "regla 23": el historial nunca se rompe, porque la
-- fila padre no puede desaparecer mientras haya hijos apuntandole. Esa regla ya
-- esta escrita y ya funciona para repuestos (ver repuesto.service.ts, eliminar):
-- alli la FK es RESTRICT, Postgres levanta 23503 y error-handler.ts lo traduce a
-- 409. Cero codigo de aplicacion.
--
-- La migracion 0008 ya habia razonado lo mismo para id_cita (_"CASCADE borraria
-- trabajo y consumo ya facturado"_). Se aplico a la cita y se olvido en el
-- vehiculo y en el cliente.
--
-- EL BUG QUE ESTO CIERRA
-- DELETE /api/clientes/:id y DELETE /api/vehiculos/:id no verifican hijos: borran
-- y el CASCADE arrastra vehiculos -> citas -> servicios -> consumos. Borrar un
-- cliente se lleva su historia completa, sin aviso.
--
-- Peor: el propio panel MIENTE al operador. El dialogo de admin.js dice
-- "Si tiene vehiculos o citas asociadas, el backend rechazara" - una promesa que
-- hoy el backend no cumple. Esta migracion hace verdadera esa promesa.
--
-- POR QUE NO UN CHEQUEO PREVIO EN EL SERVICIO
-- Un pre-check (leer hijos, decidir, borrar) INTRODUCE una carrera: entre la
-- lectura y el DELETE, otro request puede agregar un hijo. La FK RESTRICT no se
-- puede correr. La base es el arbitro; el servicio no debe duplicar su trabajo.
--
-- POR QUE SE DESCUBRE LA CONSTRAINT POR CATALOGO Y NO POR NOMBRE
-- Un DROP CONSTRAINT IF EXISTS con un nombre adivinado (vehiculo_id_cliente_fkey)
-- falla EN SILENCIO si el nombre real difiere, y el ADD posterior crearia una
-- SEGUNDA FK: la vieja CASCADE seguiria gobernando y el fix no arreglaria nada.
-- Se busca en pg_constraint la FK real entre las dos tablas y se suelta esa.
--
-- QUE NO SE TOCA (revisado y correcto)
--   cliente.auth_uid                -> ON DELETE SET NULL  (borrar el usuario de
--                                      auth no debe borrar la ficha del cliente)
--   servicio_mecanico.id_cita       -> ON DELETE SET NULL  (0008, deliberado)
--   consumo.id_servicio             -> CASCADE             (servicio.service.ts
--                                      eliminar() borra los consumos ANTES y
--                                      repone el stock; no depende del cascade)
--   consumo.id_repuesto             -> RESTRICT            (ya correcto)
--   movimiento_inventario.id_repuesto -> RESTRICT          (ya correcto)
--
-- COMO SE APLICA
-- A mano en el SQL Editor de Supabase (este proyecto no tiene CLI de migraciones).
-- Todo el archivo es UN solo statement (el bloque DO) mas un SELECT de control,
-- asi que se puede pegar entero: si algo falla, revierte completo y no queda a
-- medio aplicar. Al final el SELECT imprime el veredicto de cada FK.
-- =============================================================================

DO $$
DECLARE
  par          RECORD;
  restriccion  RECORD;
  nombre_nuevo TEXT;
BEGIN
  FOR par IN
    SELECT *
    FROM (VALUES
      ('vehiculo',          'id_cliente',  'cliente'),
      ('cita_mecanica',     'id_vehiculo', 'vehiculo'),
      ('servicio_mecanico', 'id_vehiculo', 'vehiculo'),
      ('comentario',        'id_cliente',  'cliente')
    ) AS t(tabla, columna, padre)
  LOOP
    -- 1. Soltar TODA FK real entre (tabla, columna) y (padre), sea cual sea su
    --    nombre. Se consulta el catalogo en vez de adivinar el identificador.
    FOR restriccion IN
      SELECT con.conname
      FROM pg_constraint con
      JOIN pg_attribute att
        ON att.attrelid = con.conrelid
       AND att.attnum   = ANY (con.conkey)
      WHERE con.contype  = 'f'
        AND con.conrelid = par.tabla::regclass
        AND con.confrelid = par.padre::regclass
        AND att.attname  = par.columna
    LOOP
      EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', par.tabla, restriccion.conname);
    END LOOP;

    -- 2. Recrear con RESTRICT y un nombre estable y legible.
    nombre_nuevo := par.tabla || '_' || par.columna || '_fkey';

    -- Defensivo: si por lo que sea quedo una constraint con el nombre destino
    -- (una corrida previa a medio camino), se suelta antes de crear.
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', par.tabla, nombre_nuevo);

    EXECUTE format(
      'ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %I(id) ON DELETE RESTRICT',
      par.tabla, nombre_nuevo, par.columna, par.padre
    );

    EXECUTE format(
      'COMMENT ON CONSTRAINT %I ON %I IS %L',
      nombre_nuevo, par.tabla,
      'RESTRICT deliberado: el historial no se rompe. Borrar el padre con hijos '
      || 'apunta a 409 en vez de destruirlos (regla 23). Ver migracion 0012.'
    );

    RAISE NOTICE '0012: % . % -> RESTRICT (padre %)', par.tabla, par.columna, par.padre;
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- CONTROL - mirar el veredicto de cada FK. confdeltype:
--   'r' = RESTRICT (lo que queremos)   'a' = NO ACTION (bloquea igual)
--   'c' = CASCADE  (PELIGRO: el bug sigue vivo)
--   'n' = SET NULL (correcto para auth_uid / id_cita, no aparece en esta lista)
-- ---------------------------------------------------------------------------
SELECT
  con.conname AS restriccion,
  con.confdeltype AS accion,
  CASE con.confdeltype
    WHEN 'r' THEN 'OK - RESTRICT'
    WHEN 'a' THEN 'OK - NO ACTION (bloquea igual)'
    WHEN 'c' THEN 'PELIGRO - sigue en CASCADE'
    WHEN 'n' THEN 'SET NULL'
    ELSE con.confdeltype::text
  END AS veredicto
FROM pg_constraint con
WHERE con.contype = 'f'
  AND con.conrelid IN (
    'vehiculo'::regclass,
    'cita_mecanica'::regclass,
    'servicio_mecanico'::regclass,
    'comentario'::regclass
  )
  AND con.confrelid IN ('cliente'::regclass, 'vehiculo'::regclass)
ORDER BY con.conname;
