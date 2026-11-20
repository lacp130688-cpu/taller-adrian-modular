-- 0023_restricciones_unique_columna.sql
-- =============================================================================
-- Direct UNIQUE constraints so Supabase's Table Editor shows the Unique badge
-- on cliente.email and vehiculo.placa.
--
-- WHY
-- 0022 created UNIQUE INDEXES on normalized expressions:
--   cliente.email  -> lower(btrim(translate(...)))
--   vehiculo.placa -> upper(btrim(translate(...)))
-- Those indexes are the real arbiters (case/whitespace insensitive), but the
-- Supabase Table Editor only paints the Unique badge for column-level UNIQUE
-- constraints (pg_constraint). The user asked for the badge to be visible.
--
-- SAFETY
-- A direct UNIQUE constraint is strictly weaker than the expression index: it
-- only rejects byte-identical values, while the index already rejects values
-- differing only in case/whitespace. Because those indexes are active, no two
-- rows can be byte-identical either, so ADD CONSTRAINT succeeds on current
-- data. The expression indexes remain the real rule; these are a visible,
-- redundant reinforcement.
--
-- HOW TO APPLY: manually in the Supabase SQL Editor. Run the blocks SEPARATELY.
-- If STEP 0 returns rows, resolve them before STEP 1.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- STEP 0 - DIAGNOSTIC: must return 0 rows (raw duplicates would block STEP 1)
-- ---------------------------------------------------------------------------
SELECT 'cliente.email' AS campo, email AS valor, count(*) AS cantidad
FROM cliente
WHERE email IS NOT NULL
GROUP BY email
HAVING count(*) > 1
UNION ALL
SELECT 'vehiculo.placa' AS campo, placa AS valor, count(*) AS cantidad
FROM vehiculo
GROUP BY placa
HAVING count(*) > 1
ORDER BY 1, 2;

-- ---------------------------------------------------------------------------
-- STEP 1 - DIRECT UNIQUE CONSTRAINTS (idempotent via pg_constraint check)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'cliente'::regclass
      AND contype = 'u'
      AND conname = 'cliente_email_unico'
  ) THEN
    ALTER TABLE cliente ADD CONSTRAINT cliente_email_unico UNIQUE (email);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'vehiculo'::regclass
      AND contype = 'u'
      AND conname = 'vehiculo_placa_unica'
  ) THEN
    ALTER TABLE vehiculo ADD CONSTRAINT vehiculo_placa_unica UNIQUE (placa);
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- STEP 2 - VERIFICATION (must return 2 rows)
-- ---------------------------------------------------------------------------
SELECT conrelid::regclass AS tabla, conname, pg_get_constraintdef(oid) AS definicion
FROM pg_constraint
WHERE connamespace = 'public'::regnamespace
  AND contype = 'u'
  AND conname IN ('cliente_email_unico', 'vehiculo_placa_unica')
ORDER BY 1, 2;
