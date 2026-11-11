\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM kioski.schema_version WHERE version=10) AS applied \gset
\if :applied
\echo Kioski migration 010 already applied
\else
CREATE TABLE kioski.seller_channel_verification (
  account_id uuid NOT NULL REFERENCES kioski.accounts,
  channel text NOT NULL CHECK (channel IN ('sms','whatsapp','telegram','wechat')),
  id uuid NOT NULL UNIQUE,
  target text NOT NULL CHECK (char_length(target) BETWEEN 2 AND 254),
  session_hash text NOT NULL,
  proof_hash text,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  issued_by uuid REFERENCES kioski.accounts,
  verified_at timestamptz,
  PRIMARY KEY (account_id,channel)
);
CREATE UNIQUE INDEX seller_telegram_proof ON kioski.seller_channel_verification (proof_hash)
  WHERE channel='telegram' AND proof_hash IS NOT NULL;
CREATE INDEX seller_wechat_queue ON kioski.seller_channel_verification (expires_at)
  WHERE channel='wechat' AND proof_hash IS NULL AND verified_at IS NULL;
INSERT INTO kioski.schema_version VALUES (10);
\endif
COMMIT;
