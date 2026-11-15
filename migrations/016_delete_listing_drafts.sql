\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM kioski.schema_version WHERE version=16) AS applied \gset
\if :applied
\echo Kioski migration 016 already applied
\else
CREATE FUNCTION kioski.delete_listing_draft(listing uuid, seller uuid, expected_version integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  PERFORM 1 FROM kioski.listings AS l
    WHERE l.id = listing AND l.seller_id = seller AND l.version = expected_version
      AND NOT l.moderated AND l.pending_flag IS NULL
      AND (l.status = 'draft' OR (l.status = 'archived' AND l.archived_from = 'draft'))
    FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  DELETE FROM kioski.listing_images WHERE listing_id = listing;
  DELETE FROM kioski.listings WHERE id = listing;
  RETURN true;
EXCEPTION WHEN foreign_key_violation THEN
  -- Roll back the photo deletion too if another record references this listing.
  RETURN false;
END
$$;
REVOKE ALL ON FUNCTION kioski.delete_listing_draft(uuid,uuid,integer) FROM PUBLIC;
INSERT INTO kioski.schema_version VALUES (16);
\endif
COMMIT;
