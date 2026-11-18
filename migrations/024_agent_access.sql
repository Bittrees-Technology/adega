\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM kioski.schema_version WHERE version=24) AS applied \gset
\if :applied
\echo Kioski migration 024 already applied
\else
CREATE TABLE kioski.agent_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES kioski.accounts ON DELETE CASCADE,
  credential_hash text UNIQUE NOT NULL CHECK (credential_hash ~ '^[a-f0-9]{64}$'),
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 80),
  scopes text[] NOT NULL CHECK (cardinality(scopes) BETWEEN 1 AND 3
    AND scopes <@ ARRAY['listings.manage','chat.read','chat.send']::text[]),
  expires_at timestamptz NOT NULL
);
CREATE INDEX agent_grants_account_expiry ON kioski.agent_grants(account_id,expires_at);
INSERT INTO kioski.schema_version VALUES (24);
\endif
COMMIT;
