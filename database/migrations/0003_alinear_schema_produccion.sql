-- 0003_alinear_schema_produccion.sql
-- =============================================================================
-- Alineación del esquema de PRODUCCIÓN con el diseño declarado en 0001.
--
-- POR QUÉ EXISTE
-- En producción, las tablas `cliente`, `vehiculo`, `cita_mecanica`,
-- `servicio_mecanico`, `repuesto_insumo`, `consumo` y `movimiento_inventario`
-- quedaron con ROW LEVEL SECURITY habilitada (probablemente por una versión
-- anterior del archivo 0001 aplicada a mano en el SQL Editor). El diseño
-- declarado en 0001 es RLS DESHABILITADA para esas tablas: el backend API
-- es el único mediador y lee con la clave ANÓN (getSupabaseAnon), por lo que
-- RLS activa sin políticas hace que todas esas lecturas devuelvan vacío
-- (p.ej. `obtenerPorAuthUid` no encuentra la fila del cliente y los
-- endpoints propios responden 401 "Debe iniciar sesión como cliente").
--
-- SOLO `comentario` y `horario_bloqueado` llevan RLS con políticas, como
-- declara 0001; este archivo también las re-crea por si faltaran.
--
-- IDEMPOTENTE: DISABLE RLS, DROP+CREATE POLICY y GRANT se pueden ejecutar
-- tantas veces como haga falta sin efecto secundario.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. RLS DESHABILITADA en las tablas de datos (alineación con 0001:347-353)
-- ---------------------------------------------------------------------------
ALTER TABLE cliente DISABLE ROW LEVEL SECURITY;
ALTER TABLE vehiculo DISABLE ROW LEVEL SECURITY;
ALTER TABLE cita_mecanica DISABLE ROW LEVEL SECURITY;
ALTER TABLE servicio_mecanico DISABLE ROW LEVEL SECURITY;
ALTER TABLE repuesto_insumo DISABLE ROW LEVEL SECURITY;
ALTER TABLE consumo DISABLE ROW LEVEL SECURITY;
ALTER TABLE movimiento_inventario DISABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 2. comentario: SELECT público, INSERT autenticado (0001:289-300)
-- ---------------------------------------------------------------------------
ALTER TABLE comentario ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "comentario_select_publico" ON comentario;
CREATE POLICY "comentario_select_publico"
  ON comentario FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "comentario_insert_autenticado" ON comentario;
CREATE POLICY "comentario_insert_autenticado"
  ON comentario FOR INSERT
  TO authenticated
  WITH CHECK (auth.role() = 'authenticated');

-- ---------------------------------------------------------------------------
-- 3. horario_bloqueado: SELECT público, escritura autenticada (0001:307-331)
-- ---------------------------------------------------------------------------
ALTER TABLE horario_bloqueado ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "horario_bloqueado_select_publico" ON horario_bloqueado;
CREATE POLICY "horario_bloqueado_select_publico"
  ON horario_bloqueado FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "horario_bloqueado_insert_autenticado" ON horario_bloqueado;
CREATE POLICY "horario_bloqueado_insert_autenticado"
  ON horario_bloqueado FOR INSERT
  TO authenticated
  WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "horario_bloqueado_update_autenticado" ON horario_bloqueado;
CREATE POLICY "horario_bloqueado_update_autenticado"
  ON horario_bloqueado FOR UPDATE
  TO authenticated
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "horario_bloqueado_delete_autenticado" ON horario_bloqueado;
CREATE POLICY "horario_bloqueado_delete_autenticado"
  ON horario_bloqueado FOR DELETE
  TO authenticated
  USING (auth.role() = 'authenticated');

-- ---------------------------------------------------------------------------
-- 4. GRANTS: acceso a anon / authenticated / service_role (0001:357-378)
--    Re-grant por si la aplicación manual dejó tablas sin permiso.
-- ---------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;