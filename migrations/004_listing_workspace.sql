\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT 1 FROM kioski.schema_version WHERE version = 4) AS applied \gset
\if :applied
\echo Kioski migration 004 already applied
\else
ALTER TABLE kioski.listings
  DROP CONSTRAINT listings_status_check,
  DROP CONSTRAINT listings_title_check,
  DROP CONSTRAINT listings_description_check,
  ALTER COLUMN market_id DROP NOT NULL,
  ALTER COLUMN category_id DROP NOT NULL,
  ALTER COLUMN title DROP NOT NULL,
  ALTER COLUMN description DROP NOT NULL,
  ALTER COLUMN price DROP NOT NULL,
  ALTER COLUMN currency DROP NOT NULL,
  ALTER COLUMN condition DROP NOT NULL,
  ADD COLUMN pickup_area text CHECK (char_length(pickup_area) <= 120),
  ADD COLUMN shipping boolean NOT NULL DEFAULT false,
  ADD COLUMN archived_from text CHECK (archived_from IN ('draft','active','paused','sold')),
  ADD COLUMN updated_at timestamptz,
  ADD COLUMN photos jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(photos)='array' AND jsonb_array_length(photos)<=6),
  ADD CONSTRAINT listings_status_check CHECK (status IN ('draft','active','paused','sold','archived')),
  ADD CONSTRAINT listings_title_check CHECK (char_length(title)<=120),
  ADD CONSTRAINT listings_description_check CHECK (char_length(description)<=3000),
  ADD CONSTRAINT listings_archive_check CHECK ((status='archived') = (archived_from IS NOT NULL)),
  ADD CONSTRAINT listings_complete_check CHECK (
    status='draft' OR archived_from IS NOT DISTINCT FROM 'draft' OR
    (market_id IS NOT NULL AND category_id IS NOT NULL AND title IS NOT NULL AND char_length(title)>=2 AND description IS NOT NULL AND char_length(description)>=2
     AND price IS NOT NULL AND currency IS NOT NULL AND condition IS NOT NULL)
  ),
  ADD CONSTRAINT listings_category_market_check CHECK (category_id IS NULL OR market_id IS NOT NULL);
CREATE TABLE kioski.listing_images (
  id uuid PRIMARY KEY,
  listing_id uuid NOT NULL REFERENCES kioski.listings (id),
  slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 12),
  width integer NOT NULL CHECK (width BETWEEN 1 AND 1600),
  height integer NOT NULL CHECK (height BETWEEN 1 AND 1600),
  state text NOT NULL DEFAULT 'uploading' CHECK (state IN ('uploading','ready','removing')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (listing_id,slot)
);
INSERT INTO kioski.schema_version VALUES (4);
\endif
COMMIT;
