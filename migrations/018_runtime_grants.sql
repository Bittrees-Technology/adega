\set ON_ERROR_STOP on
BEGIN;
REVOKE ALL ON kioski.markets,kioski.categories FROM :"runtime_role";
REVOKE UPDATE(name,description,market_group,country,city,version) ON kioski.markets FROM :"runtime_role";
GRANT SELECT ON kioski.markets,kioski.categories TO :"runtime_role";
COMMIT;
