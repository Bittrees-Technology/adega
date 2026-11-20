\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM adega.schema_version WHERE version=19) AS applied \gset
\if :applied
\echo Adega migration 019 already applied
\else
WITH wine_type(template_key,name) AS (VALUES
    ('red','Red'),
    ('white','White'),
    ('rose','Rosé'),
    ('sparkling','Sparkling'),
    ('fortified','Fortified'),
    ('orange','Orange'),
    ('dessert','Dessert'),
    ('alcohol-free','Alcohol-free'))
INSERT INTO adega.categories(market_id,template_key,name)
  SELECT m.id,t.template_key,t.name FROM adega.markets m CROSS JOIN wine_type t WHERE m.approved;

INSERT INTO adega.schema_version VALUES (19);
\endif
COMMIT;
