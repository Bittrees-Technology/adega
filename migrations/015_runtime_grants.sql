\set ON_ERROR_STOP on
BEGIN;
GRANT SELECT, INSERT ON kioski.ratings TO :"runtime_role";
GRANT UPDATE (score) ON kioski.ratings TO :"runtime_role";
GRANT UPDATE (vendor_id,vendor_bio) ON kioski.accounts TO :"runtime_role";
COMMIT;
