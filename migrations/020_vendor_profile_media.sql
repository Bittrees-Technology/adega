\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM kioski.schema_version WHERE version=20) AS applied \gset
\if :applied
\echo Kioski migration 020 already applied
\else
ALTER TABLE kioski.accounts
  ADD COLUMN vendor_website text CHECK (length(vendor_website) <= 2048 AND vendor_website ~ '^https?://'),
  ADD COLUMN vendor_photo_id uuid,
  ADD COLUMN vendor_photo_webp bytea CHECK (octet_length(vendor_photo_webp) BETWEEN 1 AND 262144),
  ADD CONSTRAINT vendor_photo_pair CHECK ((vendor_photo_id IS NULL) = (vendor_photo_webp IS NULL));
CREATE UNIQUE INDEX accounts_vendor_photo_id ON kioski.accounts (vendor_photo_id) WHERE vendor_photo_id IS NOT NULL;
INSERT INTO kioski.schema_version VALUES (20);
\endif
COMMIT;
