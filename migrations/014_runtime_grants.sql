\set ON_ERROR_STOP on
BEGIN;
GRANT SELECT, INSERT ON kioski.listing_reports TO :"runtime_role";
GRANT UPDATE (reviewed_at) ON kioski.listing_reports TO :"runtime_role";
GRANT UPDATE (pending_flag) ON kioski.listings TO :"runtime_role";
COMMIT;
