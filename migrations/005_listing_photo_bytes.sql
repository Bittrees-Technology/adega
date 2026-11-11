\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT 1 FROM kioski.schema_version WHERE version = 5) AS applied \gset
\if :applied
\echo Kioski migration 005 already applied
\else
ALTER TABLE kioski.listing_images
  ADD COLUMN thumbnail_webp bytea,
  ADD COLUMN detail_webp bytea,
  ADD CONSTRAINT listing_images_ready_bytes_check CHECK (
    state <> 'ready' OR (thumbnail_webp IS NOT NULL AND detail_webp IS NOT NULL)
  );
INSERT INTO kioski.schema_version VALUES (5);
\endif
COMMIT;
