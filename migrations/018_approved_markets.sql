\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM adega.schema_version WHERE version=18) AS applied \gset
\if :applied
\echo Adega migration 018 already applied
\else
ALTER TABLE adega.markets ADD COLUMN approved boolean NOT NULL DEFAULT false;
ALTER TABLE adega.markets ADD CONSTRAINT approved_market_group CHECK (NOT approved OR market_group <> 'other');
CREATE UNIQUE INDEX markets_approved_group ON adega.markets (market_group) WHERE approved;
-- This non-login account owns the fixed region directory.
INSERT INTO adega.accounts(identity) VALUES ('system:adega:markets') ON CONFLICT(identity) DO NOTHING;
WITH seed(slug,name) AS (VALUES
    ('douro','Douro'),
    ('vinho-verde','Vinho Verde'),
    ('dao','Dão'),
    ('bairrada','Bairrada'),
    ('alentejo','Alentejo'),
    ('lisboa','Lisboa'),
    ('tejo','Tejo'),
    ('setubal','Península de Setúbal'),
    ('algarve','Algarve'),
    ('beira-interior','Beira Interior'),
    ('tras-os-montes','Trás-os-Montes'),
    ('tavora-varosa','Távora-Varosa'),
    ('madeira','Madeira'),
    ('acores','Açores'),
    ('international','International'))
INSERT INTO adega.markets(owner_id,market_group,slug,name,description,approved)
  SELECT a.id,s.slug,s.slug,s.name,'Browse wine from '||s.name||'.',true
  FROM seed s CROSS JOIN adega.accounts a WHERE a.identity='system:adega:markets';

INSERT INTO adega.schema_version VALUES (18);
\endif
COMMIT;
