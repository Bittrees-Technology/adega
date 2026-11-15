\set ON_ERROR_STOP on
BEGIN;
GRANT EXECUTE ON FUNCTION kioski.delete_listing_draft(uuid,uuid,integer) TO :"runtime_role";
COMMIT;
