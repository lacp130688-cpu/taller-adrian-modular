-- 0022_unicidad_contactos.sql
-- =============================================================================
-- Database-level uniqueness for the three identity/contact fields: email,
-- plate and phone.
--
-- Email and plate already had unique indexes defined in 0013 and 0009. They are
-- re-asserted here with IF NOT EXISTS because the repo has no applied-migration
-- ledger: if either migration was never run, this closes the gap. Phone NEVER
-- had a unique index - 0015 left it as a format CHECK only, arguing that two
-- people may share a number. That decision is deliberately reversed here at the
-- user's explicit request.
--
-- CONSEQUENCE: a phone number can no longer be stored twice. Shared numbers
-- (households, businesses) will be rejected with 23505. The application-level
-- duplicate check remains as the friendly message; the database is now the
-- final arbiter.
--
-- HOW TO APPLY: manually in the Supabase SQL Editor. Run the blocks SEPARATELY:
-- everything pasted runs in one transaction, so a failure at the end rolls
-- everything back. If STEP 0 returns rows, resolve those duplicates before
-- running STEP 1 (STEP 1 will fail, harmlessly, while they exist).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- STEP 0 - DIAGNOSTIC (run BEFORE the indexes)
-- ---------------------------------------------------------------------------
-- Any rows here mean the phone unique index in STEP 1 will FAIL. Decide which
-- record is correct; do not delete a customer blindly (vehicles/history hang
-- off it).
SELECT btrim(telefono) AS telefono_normalizado,
       count(*) AS cantidad,
       array_agg(id ORDER BY id) AS ids,
       array_agg(nombre ORDER BY id) AS nombres
FROM cliente
WHERE telefono IS NOT NULL
GROUP BY 1
HAVING count(*) > 1
ORDER BY cantidad DESC, telefono_normalizado;

-- ---------------------------------------------------------------------------
-- STEP 1 - UNIQUE INDEXES (idempotent)
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS cliente_email_unico_uidx
  ON cliente (lower(btrim(translate(email, chr(160) || chr(9) || chr(10) || chr(13), '    '))))
  WHERE email IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS vehiculo_placa_unica_uidx
  ON vehiculo (upper(btrim(translate(placa, chr(160) || chr(9) || chr(10) || chr(13), '    '))));

CREATE UNIQUE INDEX IF NOT EXISTS cliente_telefono_unico_uidx
  ON cliente (btrim(telefono))
  WHERE telefono IS NOT NULL;

-- ---------------------------------------------------------------------------
-- STEP 2 - VERIFICATION (must return 3 rows)
-- ---------------------------------------------------------------------------
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND indexname IN (
    'cliente_email_unico_uidx',
    'vehiculo_placa_unica_uidx',
    'cliente_telefono_unico_uidx'
  )
ORDER BY indexname;
