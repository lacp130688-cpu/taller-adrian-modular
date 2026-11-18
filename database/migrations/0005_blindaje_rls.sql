-- =============================================================================
-- 0005_blindaje_rls.sql  (VERSION SIMPLIFICADA — v2)
-- Taller Adrian — blindaje RLS de las tablas de negocio.
--
-- Target: PostgreSQL 15 (Supabase). Ejecutable tal cual en el SQL Editor.
-- Idempotente: DROP POLICY IF EXISTS / ENABLE ROW LEVEL SECURITY son
-- re-ejecutables sin efecto.
--
-- CONTEXTO (Fases previas ya aplicadas):
--   0001 otorgo `GRANT ALL ON ALL TABLES ... TO anon` y dejo RLS DESHABILITADO
--   en las tablas de negocio (seguridad "a nivel de aplicacion"). La anon key
--   es PUBLICA (viaja en el frontend): cualquiera podia leer/escribir TODAS las
--   tablas directo por PostgREST /rest/v1/ (PII de clientes, servicios y el
--   costo interno repuesto_insumo.precio_compra).
--   El backend fue REFACTORIZADO para usar la service role key en TODOS sus
--   queries (lib/repositories/*) y redesplegado a Workers. La service role
--   BYPASA RLS: habilitar RLS no altera ningun endpoint de la aplicacion.
--
-- MODELO RESULTANTE:
--   anon          -> sin privilegios (REVOKE) y sin policies: queda AISLADO.
--   authenticated -> sin policies en las tablas de negocio: falla cerrado
--                    (0 filas). Un JWT de cliente no expone datos del taller.
--   service_role  -> bypasa RLS (la app Next queda intacta).
--   comentario / horario_bloqueado -> conservan sus policies publicas de 0001
--                    (SELECT publico + escritura autenticada): unica apertura
--                    deliberada del modelo.
--
-- NOTA: las edge functions de Supabase Functions (consultar-stock,
-- registrar-entrada/salida, calcular-costo, generar-recibo) NO tienen callers
-- en frontend ni backend (auditoria). Usan anon key + JWT del usuario; con
-- este blindaje devolverian 0 filas por PostgREST si se desplegaran. Se
-- documenta aqui para cuando se decida habilitarlas: requeriran policies
-- propias por rol en ese momento.
-- =============================================================================


-- =============================================================================
-- 1. REVOKE — anon pierde la puerta trasera por privilegio directo.
--    (defensa en profundidad: aunque RLS estuviera off un rato, anon ya no
--    puede ejecutar nada en public con la anon key).
-- =============================================================================
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon;

-- Tablas creadas a futuro por SQL no deben volver a quedar expuestas a anon:
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon;


-- =============================================================================
-- 2. ENABLE RLS — todas las tablas de negocio.
--    (comentario y horario_bloqueado ya estaban habilitadas en 0001; el ALTER
--    es idempotente y las volvemos a declarar por claridad).
-- =============================================================================
ALTER TABLE cliente                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehiculo                ENABLE ROW LEVEL SECURITY;
ALTER TABLE cita_mecanica           ENABLE ROW LEVEL SECURITY;
ALTER TABLE servicio_mecanico       ENABLE ROW LEVEL SECURITY;
ALTER TABLE repuesto_insumo         ENABLE ROW LEVEL SECURITY;
ALTER TABLE consumo                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE movimiento_inventario   ENABLE ROW LEVEL SECURITY;
ALTER TABLE horario_bloqueado       ENABLE ROW LEVEL SECURITY;
ALTER TABLE comentario              ENABLE ROW LEVEL SECURITY;


-- =============================================================================
-- 3. POLICIES PUBLICAS EXISTENTES (0001) — reafirmadas por idempotencia.
--    Unica apertura deliberada: resenas publicas y agenda cerrada, tal como el
--    proyecto ya lo habia decidido. Las 7 tablas de negocio NO reciben policy:
--    RLS + sin policy = deny para anon y authenticated (service_role bypasa).
-- =============================================================================

DROP POLICY IF EXISTS "comentario_select_publico" ON comentario;
CREATE POLICY "comentario_select_publico"
  ON comentario FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "comentario_insert_autenticado" ON comentario;
CREATE POLICY "comentario_insert_autenticado"
  ON comentario FOR INSERT
  TO authenticated
  WITH CHECK (auth.role() = 'authenticated');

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


-- =============================================================================
-- 4. LECTURA DE VERIFICACION (opcional, para el SQL Editor)
--
--    -- Las 9 tablas de negocio deben tener rlsenabled = t:
--    SELECT relname, relrowsecurity
--    FROM pg_class
--    WHERE relnamespace = 'public'::regnamespace
--      AND relkind = 'r'
--    ORDER BY relname;
--
--    -- Debe devolver exactamente 6 policies (2 comentario + 4 horario):
--    SELECT schemaname, tablename, policyname
--    FROM pg_policies
--    WHERE schemaname = 'public'
--    ORDER BY tablename, policyname;
-- =============================================================================