\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM adega.schema_version WHERE version=13) AS applied \gset
\if :applied
\echo Adega migration 013 already applied
\else
CREATE TABLE adega.seller_social_authorizations (
  account_id uuid NOT NULL REFERENCES adega.accounts,
  channel text NOT NULL CHECK (channel IN ('facebook','instagram','twitter')),
  target text NOT NULL,
  session_hash text NOT NULL,
  state_hash text NOT NULL,
  verifier text NOT NULL,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (account_id,channel)
);
INSERT INTO adega.schema_version VALUES (13);
\endif
COMMIT;
