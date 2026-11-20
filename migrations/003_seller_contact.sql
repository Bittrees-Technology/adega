\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT 1 FROM adega.schema_version WHERE version = 3) AS applied \gset
\if :applied
\echo Adega migration 003 already applied
\else
ALTER TABLE adega.accounts
  ADD COLUMN contact_options jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(contact_options) = 'object'),
  ADD COLUMN contact_version integer NOT NULL DEFAULT 0;
INSERT INTO adega.schema_version VALUES (3);
\endif
COMMIT;
