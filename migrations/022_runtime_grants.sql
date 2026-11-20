\set ON_ERROR_STOP on
BEGIN;
GRANT SELECT ON adega.public_reports TO :"runtime_role";
GRANT INSERT (target_kind,target_id,reason) ON adega.public_reports TO :"runtime_role";
GRANT UPDATE (reviewed_at,reviewed_by,review_reason,outcome) ON adega.public_reports TO :"runtime_role";
COMMIT;
