\set ON_ERROR_STOP on
BEGIN;
GRANT UPDATE (wine) ON adega.listings TO :"runtime_role";
COMMIT;
