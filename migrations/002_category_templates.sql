\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT 1 FROM adega.schema_version WHERE version = 2) AS applied \gset
\if :applied
\echo Adega migration 002 already applied
\else
ALTER TABLE adega.categories ADD COLUMN template_key text;
CREATE UNIQUE INDEX categories_template ON adega.categories (market_id, template_key)
  WHERE template_key IS NOT NULL;
INSERT INTO adega.schema_version VALUES (2);
\endif
COMMIT;
