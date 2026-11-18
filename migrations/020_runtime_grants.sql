\set ON_ERROR_STOP on
BEGIN;
GRANT UPDATE (vendor_website,vendor_photo_id,vendor_photo_webp) ON kioski.accounts TO :"runtime_role";
COMMIT;
