\set ON_ERROR_STOP on
BEGIN;
GRANT SELECT,INSERT ON adega.chat_relationships,adega.chat_reports,adega.chat_forwards TO :"runtime_role";
GRANT UPDATE (blocked) ON adega.chat_relationships TO :"runtime_role";
GRANT UPDATE (reviewed_at,reviewer_id) ON adega.chat_reports TO :"runtime_role";
GRANT UPDATE (chat_forward) ON adega.accounts TO :"runtime_role";
COMMIT;
