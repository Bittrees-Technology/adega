\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM kioski.schema_version WHERE version=21) AS applied \gset
\if :applied
\echo Kioski migration 021 already applied
\else
ALTER TABLE kioski.accounts ADD COLUMN appearance text CHECK (appearance IN ('system','light','dark'));
INSERT INTO kioski.schema_version VALUES (21);
\endif
COMMIT;
