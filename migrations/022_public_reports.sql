\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM kioski.schema_version WHERE version=22) AS applied \gset
\if :applied
\echo Kioski migration 022 already applied
\else
CREATE TABLE kioski.public_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_kind text NOT NULL CHECK (target_kind IN ('listing','vendor')),
  target_id uuid NOT NULL,
  reason text NOT NULL CHECK (length(reason) BETWEEN 2 AND 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES kioski.accounts,
  review_reason text CHECK (length(review_reason) BETWEEN 2 AND 500),
  outcome text CHECK (outcome IN ('reviewed','hide')),
  CHECK ((reviewed_at IS NULL AND reviewed_by IS NULL AND review_reason IS NULL AND outcome IS NULL)
    OR (reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL AND review_reason IS NOT NULL AND outcome IS NOT NULL))
);
CREATE INDEX public_reports_pending ON kioski.public_reports(id) WHERE reviewed_at IS NULL;
CREATE UNIQUE INDEX public_reports_pending_duplicate ON kioski.public_reports(target_kind,target_id,md5(reason))
  WHERE reviewed_at IS NULL;
INSERT INTO kioski.schema_version VALUES (22);
\endif
COMMIT;
