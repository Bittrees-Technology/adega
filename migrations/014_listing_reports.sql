\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM adega.schema_version WHERE version=14) AS applied \gset
\if :applied
\echo Adega migration 014 already applied
\else
CREATE TABLE adega.listing_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES adega.listings,
  reporter_id uuid NOT NULL REFERENCES adega.accounts,
  reason text NOT NULL CHECK (length(reason) BETWEEN 2 AND 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  UNIQUE (listing_id, reporter_id)
);
CREATE INDEX listing_reports_pending ON adega.listing_reports (id DESC) WHERE reviewed_at IS NULL;
ALTER TABLE adega.listings ADD COLUMN pending_flag uuid REFERENCES adega.listing_reports,
  ADD CONSTRAINT listings_pending_flag_hidden CHECK (pending_flag IS NULL OR moderated) NOT VALID;
INSERT INTO adega.schema_version VALUES (14);
\endif
COMMIT;
