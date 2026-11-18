\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM kioski.schema_version WHERE version=23) AS applied \gset
\if :applied
\echo Kioski migration 023 already applied
\else
CREATE TABLE kioski.chat_inbox_state (
  account_id uuid NOT NULL REFERENCES kioski.accounts ON DELETE CASCADE,
  thread_id uuid NOT NULL REFERENCES kioski.threads ON DELETE CASCADE,
  archived boolean NOT NULL DEFAULT false,
  hidden_through bigint CHECK (hidden_through >= 0),
  PRIMARY KEY (account_id,thread_id)
);
CREATE INDEX chat_inbox_state_thread ON kioski.chat_inbox_state(thread_id);
INSERT INTO kioski.schema_version VALUES (23);
\endif
COMMIT;
