\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT 1 FROM kioski.schema_version WHERE version = 7) AS applied \gset
\if :applied
\echo Kioski migration 007 already applied
\else
ALTER TABLE kioski.listings ADD COLUMN tags jsonb NOT NULL DEFAULT '[]'
  CHECK (jsonb_typeof(tags)='array' AND jsonb_array_length(tags)<=5);
CREATE INDEX listings_active_tags ON kioski.listings USING gin
  (jsonb_to_tsvector('simple'::regconfig,tags,'["string"]'::jsonb)) WHERE status='active' AND NOT moderated;
INSERT INTO kioski.schema_version VALUES (7);
\endif
COMMIT;
