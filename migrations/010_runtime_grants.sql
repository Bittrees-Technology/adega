\set ON_ERROR_STOP on
BEGIN;
GRANT SELECT,INSERT,DELETE ON kioski.seller_channel_verification TO :"runtime_role";
GRANT UPDATE (id,target,session_hash,proof_hash,expires_at,attempts,issued_by,verified_at)
  ON kioski.seller_channel_verification TO :"runtime_role";
COMMIT;
