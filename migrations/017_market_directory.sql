\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM kioski.schema_version WHERE version=17) AS applied \gset
\if :applied
\echo Kioski migration 017 already applied
\else
ALTER TABLE kioski.markets
  ADD COLUMN market_group text NOT NULL DEFAULT 'other' CHECK (market_group IN ('home','electronics','personal','mobility','creative','business','other')),
  ADD COLUMN country text CHECK (country ~ '^[A-Z]{2}$'),
  ADD COLUMN city text CHECK (char_length(city) BETWEEN 1 AND 100),
  ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version>0),
  ADD CONSTRAINT market_city_country CHECK (city IS NULL OR country IS NOT NULL);
ALTER TABLE kioski.listings
  ADD COLUMN country text CHECK (country ~ '^[A-Z]{2}$'),
  ADD COLUMN city text CHECK (char_length(city) BETWEEN 1 AND 100),
  ADD CONSTRAINT listing_city_country CHECK (city IS NULL OR country IS NOT NULL);
CREATE INDEX markets_location ON kioski.markets (country,lower(city),slug);
CREATE INDEX markets_group ON kioski.markets (market_group,slug);
CREATE INDEX listings_location ON kioski.listings (country,lower(city),position DESC) WHERE status='active' AND NOT moderated;
INSERT INTO kioski.schema_version VALUES (17);
\endif
COMMIT;
