\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM kioski.schema_version WHERE version=11) AS applied \gset
\if :applied
\echo Kioski migration 011 already applied
\else
ALTER TABLE kioski.seller_channel_verification DROP CONSTRAINT seller_channel_verification_channel_check,
  ADD CONSTRAINT seller_channel_verification_channel_check
    CHECK (channel IN ('sms','whatsapp','telegram','wechat','facebook','instagram','twitter'));
CREATE INDEX seller_manual_verification_queue ON kioski.seller_channel_verification (expires_at)
  WHERE channel IN ('wechat','facebook','instagram','twitter') AND proof_hash IS NULL AND verified_at IS NULL;
DROP INDEX kioski.seller_wechat_queue;
INSERT INTO kioski.schema_version VALUES (11);
\endif
COMMIT;
