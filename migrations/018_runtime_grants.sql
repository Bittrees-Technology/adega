\set ON_ERROR_STOP on
BEGIN;
REVOKE ALL ON adega.markets,adega.categories FROM :"runtime_role";
REVOKE UPDATE(name,description,market_group,country,city,version) ON adega.markets FROM :"runtime_role";
GRANT SELECT ON adega.markets,adega.categories TO :"runtime_role";
COMMIT;
