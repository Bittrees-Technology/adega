\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM kioski.schema_version WHERE version=9) AS applied \gset
\if :applied
\echo Kioski migration 009 already applied
\else
ALTER TABLE kioski.accounts ADD COLUMN forward_email text CHECK (char_length(forward_email) BETWEEN 3 AND 254),
  ADD COLUMN verified_contact_email text CHECK (char_length(verified_contact_email) BETWEEN 3 AND 254);
CREATE TABLE kioski.contact_email_challenges (
  account_id uuid NOT NULL REFERENCES kioski.accounts,
  purpose text NOT NULL CHECK (purpose IN ('forwarding','seller')),
  session_hash text NOT NULL,
  challenge_hash text NOT NULL,
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254),
  proof_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  PRIMARY KEY (account_id,purpose)
);
INSERT INTO kioski.schema_version VALUES (9);
\endif
COMMIT;
