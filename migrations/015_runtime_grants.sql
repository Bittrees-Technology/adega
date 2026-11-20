\set ON_ERROR_STOP on
BEGIN;
GRANT SELECT, INSERT ON adega.ratings TO :"runtime_role";
GRANT UPDATE (score) ON adega.ratings TO :"runtime_role";
GRANT UPDATE (vendor_id,vendor_bio) ON adega.accounts TO :"runtime_role";
COMMIT;
