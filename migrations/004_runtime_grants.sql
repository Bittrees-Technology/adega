\set ON_ERROR_STOP on
BEGIN;
GRANT SELECT, INSERT, DELETE ON kioski.listing_images TO :"runtime_role";
GRANT UPDATE (state) ON kioski.listing_images TO :"runtime_role";
GRANT UPDATE (market_id,pickup_area,shipping,archived_from,updated_at,photos)
  ON kioski.listings TO :"runtime_role";
COMMIT;
