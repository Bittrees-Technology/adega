\set ON_ERROR_STOP on
BEGIN;
GRANT UPDATE (name,description,market_group,country,city,version) ON adega.markets TO :"runtime_role";
GRANT UPDATE (country,city) ON adega.listings TO :"runtime_role";
COMMIT;
