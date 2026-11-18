\set ON_ERROR_STOP on
BEGIN;
GRANT SELECT, DELETE ON kioski.agent_grants TO :"runtime_role";
GRANT INSERT (account_id,credential_hash,label,scopes,expires_at)
  ON kioski.agent_grants TO :"runtime_role";
COMMIT;
