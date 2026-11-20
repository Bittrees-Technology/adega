\set ON_ERROR_STOP on
BEGIN;
GRANT UPDATE (appearance) ON adega.accounts TO :"runtime_role";
COMMIT;
