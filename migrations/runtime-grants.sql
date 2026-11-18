\set ON_ERROR_STOP on
-- psql -v runtime_role=kioski_runtime -f migrations/runtime-grants.sql
BEGIN;
GRANT USAGE ON SCHEMA kioski TO :"runtime_role";
GRANT SELECT ON ALL TABLES IN SCHEMA kioski TO :"runtime_role";
GRANT INSERT ON kioski.accounts, kioski.sessions, kioski.challenges, kioski.quotas,
  kioski.markets, kioski.categories, kioski.listings, kioski.threads,
  kioski.messages, kioski.moderation_audit TO :"runtime_role";
GRANT UPDATE (identity,seller_name,contact_options,contact_version) ON kioski.accounts TO :"runtime_role";
GRANT UPDATE (attempts) ON kioski.challenges TO :"runtime_role";
GRANT UPDATE ON kioski.quotas TO :"runtime_role";
GRANT UPDATE (title,description,price,currency,condition,category_id,status,moderated,version)
  ON kioski.listings TO :"runtime_role";
GRANT UPDATE (body) ON kioski.messages TO :"runtime_role";
GRANT UPDATE (buyer_id) ON kioski.threads TO :"runtime_role";
GRANT DELETE ON kioski.sessions,kioski.challenges TO :"runtime_role";
GRANT USAGE ON ALL SEQUENCES IN SCHEMA kioski TO :"runtime_role";
COMMIT;
\ir 004_runtime_grants.sql
\ir 006_runtime_grants.sql
\ir 007_runtime_grants.sql
\ir 008_runtime_grants.sql
\ir 009_runtime_grants.sql
\ir 010_runtime_grants.sql
\ir 013_runtime_grants.sql
\ir 014_runtime_grants.sql
\ir 015_runtime_grants.sql
\ir 016_runtime_grants.sql
\ir 017_runtime_grants.sql
\ir 018_runtime_grants.sql
\ir 020_runtime_grants.sql
\ir 021_runtime_grants.sql
\ir 022_runtime_grants.sql
\ir 023_runtime_grants.sql
\ir 024_runtime_grants.sql
