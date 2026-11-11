\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM kioski.schema_version WHERE version=8) AS applied \gset
\if :applied
\echo Kioski migration 008 already applied
\else
ALTER TABLE kioski.accounts ADD COLUMN chat_forward boolean NOT NULL DEFAULT false;
CREATE TABLE kioski.chat_relationships (
  seller_id uuid NOT NULL REFERENCES kioski.accounts,
  buyer_id uuid NOT NULL REFERENCES kioski.accounts,
  blocked boolean NOT NULL DEFAULT false,
  PRIMARY KEY (seller_id,buyer_id),
  CHECK (seller_id<>buyer_id)
);
CREATE TABLE kioski.chat_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL UNIQUE REFERENCES kioski.threads,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 2 AND 500),
  message_excerpt text NOT NULL CHECK (char_length(message_excerpt) BETWEEN 2 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewer_id uuid REFERENCES kioski.accounts
);
CREATE TABLE kioski.chat_forwards (
  author_id uuid NOT NULL,
  message_id uuid NOT NULL,
  PRIMARY KEY (author_id,message_id),
  FOREIGN KEY (author_id,message_id) REFERENCES kioski.messages (author_id,id)
);
INSERT INTO kioski.schema_version VALUES (8);
\endif
COMMIT;
