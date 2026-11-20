\set ON_ERROR_STOP on
BEGIN;
GRANT SELECT ON adega.chat_inbox_state TO :"runtime_role";
GRANT INSERT (account_id,thread_id,archived,hidden_through) ON adega.chat_inbox_state TO :"runtime_role";
GRANT UPDATE (archived,hidden_through) ON adega.chat_inbox_state TO :"runtime_role";
COMMIT;
