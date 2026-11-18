\set ON_ERROR_STOP on
BEGIN;
GRANT UPDATE (appearance) ON kioski.accounts TO :"runtime_role";
COMMIT;
