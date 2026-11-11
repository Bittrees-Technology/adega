\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT 1 FROM kioski.schema_version WHERE version = 6) AS applied \gset
\if :applied
\echo Kioski migration 006 already applied
\else
ALTER TABLE kioski.listing_images
  ADD COLUMN thumbnail_cid text CHECK (thumbnail_cid ~ '^b[a-z2-7]{58}$'),
  ADD COLUMN detail_cid text CHECK (detail_cid ~ '^b[a-z2-7]{58}$');
INSERT INTO kioski.schema_version VALUES (6);
\endif
COMMIT;
