\set ON_ERROR_STOP on
BEGIN;
GRANT SELECT, INSERT ON adega.listing_reports TO :"runtime_role";
GRANT UPDATE (reviewed_at) ON adega.listing_reports TO :"runtime_role";
GRANT UPDATE (pending_flag) ON adega.listings TO :"runtime_role";
COMMIT;
