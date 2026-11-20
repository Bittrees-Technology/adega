\set ON_ERROR_STOP on
BEGIN;
GRANT SELECT,INSERT,DELETE ON adega.seller_social_authorizations TO :"runtime_role";
GRANT UPDATE (target,session_hash,state_hash,verifier,expires_at)
  ON adega.seller_social_authorizations TO :"runtime_role";
COMMIT;
