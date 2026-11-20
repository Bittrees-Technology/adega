\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM adega.schema_version WHERE version=25) AS applied \gset
\if :applied
\echo Adega migration 025 already applied
\else
ALTER TABLE adega.listings
  ADD COLUMN wine jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(wine)='object');
CREATE INDEX listings_wine_vintage ON adega.listings ((wine->>'vintage'),position DESC)
  WHERE status='active' AND NOT moderated;
CREATE INDEX listings_wine_search ON adega.listings
  USING gin (jsonb_to_tsvector('simple'::regconfig,wine,'["string"]'::jsonb))
  WHERE status='active' AND NOT moderated;
INSERT INTO adega.schema_version VALUES (25);
\endif
COMMIT;
