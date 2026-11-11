\set ON_ERROR_STOP on
BEGIN;
GRANT SELECT,INSERT,DELETE ON kioski.contact_email_challenges TO :"runtime_role";
GRANT UPDATE (session_hash,challenge_hash,email,proof_hash,expires_at,attempts)
  ON kioski.contact_email_challenges TO :"runtime_role";
GRANT UPDATE (forward_email,verified_contact_email) ON kioski.accounts TO :"runtime_role";
COMMIT;
