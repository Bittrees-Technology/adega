\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM kioski.schema_version WHERE version=15) AS applied \gset
\if :applied
\echo Kioski migration 015 already applied
\else
ALTER TABLE kioski.accounts ADD COLUMN vendor_id uuid UNIQUE,
  ADD COLUMN vendor_bio text CHECK (length(vendor_bio) <= 500);
UPDATE kioski.accounts SET vendor_id=gen_random_uuid();
ALTER TABLE kioski.accounts ALTER COLUMN vendor_id SET DEFAULT gen_random_uuid();
CREATE TABLE kioski.ratings (
  seller_id uuid NOT NULL REFERENCES kioski.accounts(id),
  listing_id uuid,
  rater_id uuid NOT NULL REFERENCES kioski.accounts(id),
  score smallint NOT NULL CHECK (score BETWEEN 1 AND 5),
  CHECK (seller_id <> rater_id),
  FOREIGN KEY (listing_id,seller_id) REFERENCES kioski.listings(id,seller_id),
  UNIQUE NULLS NOT DISTINCT (seller_id,listing_id,rater_id)
);
INSERT INTO kioski.schema_version VALUES (15);
\endif
COMMIT;
