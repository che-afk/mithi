-- Apply to the TiDB reference database after selecting mithi_v2.
-- The marketplace and staff portals write these columns alongside split names.
ALTER TABLE users ADD COLUMN IF NOT EXISTS name VARCHAR(120) NOT NULL DEFAULT '';
ALTER TABLE addresses ADD COLUMN IF NOT EXISTS full_name VARCHAR(150) NOT NULL DEFAULT '';

START TRANSACTION;

UPDATE users
SET name = LEFT(CONCAT_WS(' ', NULLIF(TRIM(first_name), ''), NULLIF(TRIM(last_name), '')), 120),
    updated_at = updated_at
WHERE name = ''
  AND (NULLIF(TRIM(first_name), '') IS NOT NULL OR NULLIF(TRIM(last_name), '') IS NOT NULL);

UPDATE addresses
SET full_name = LEFT(CONCAT_WS(' ', NULLIF(TRIM(first_name), ''), NULLIF(TRIM(last_name), '')), 150)
WHERE full_name = ''
  AND (NULLIF(TRIM(first_name), '') IS NOT NULL OR NULLIF(TRIM(last_name), '') IS NOT NULL);

COMMIT;
