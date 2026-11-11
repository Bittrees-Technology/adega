\set ON_ERROR_STOP on
BEGIN;
GRANT SELECT,INSERT ON kioski.chat_relationships,kioski.chat_reports,kioski.chat_forwards TO :"runtime_role";
GRANT UPDATE (blocked) ON kioski.chat_relationships TO :"runtime_role";
GRANT UPDATE (reviewed_at,reviewer_id) ON kioski.chat_reports TO :"runtime_role";
GRANT UPDATE (chat_forward) ON kioski.accounts TO :"runtime_role";
COMMIT;
