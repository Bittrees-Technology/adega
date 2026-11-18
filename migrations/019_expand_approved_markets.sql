\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM kioski.schema_version WHERE version=19) AS applied \gset
\if :applied
\echo Kioski migration 019 already applied
\else
ALTER TABLE kioski.markets
  DROP CONSTRAINT markets_market_group_check,
  DROP CONSTRAINT approved_market_group,
  ADD CONSTRAINT markets_market_group_check CHECK (market_group IN ('home','electronics','personal','mobility','creative','business','pantry','farm','events','other')),
  ADD CONSTRAINT approved_market_group CHECK (NOT approved OR market_group IN ('home','electronics','personal','mobility','creative','business','pantry','farm','events'));

WITH seed(market_group,slug,name,description) AS (VALUES
    ('pantry','pantry-beverages','Pantry & beverages','Shop shelf-stable groceries, coffee, tea, snacks and non-alcoholic drinks.'),
    ('farm','farm-ranch','Farm & ranch','Shop farm equipment, irrigation and supplies for animal care and harvest.'),
    ('events','events-celebrations','Events & celebrations','Shop party kits, decorations and supplies for celebrations and events.'))
INSERT INTO kioski.markets(owner_id,market_group,slug,name,description,approved)
  SELECT (SELECT id FROM kioski.accounts WHERE identity='system:kioski:markets'),
    market_group,slug,name,description,true FROM seed;

WITH seed(market_group,template_key,name) AS (VALUES
    ('pantry','shelf-stable-groceries','Shelf-stable groceries'),
    ('pantry','coffee-tea','Coffee & tea'),
    ('pantry','snacks-sweets','Snacks & sweets'),
    ('pantry','sauces-seasonings','Sauces & seasonings'),
    ('pantry','non-alcoholic-drinks','Non-alcoholic drinks'),
    ('farm','farm-equipment','Farm equipment'),
    ('farm','irrigation-supplies','Irrigation supplies'),
    ('farm','fencing-enclosures','Fencing & enclosures'),
    ('farm','livestock-poultry-supplies','Livestock & poultry supplies'),
    ('farm','harvest-storage','Harvest & storage'),
    ('events','party-kits','Party kits'),
    ('events','wedding-decor','Wedding decor'),
    ('events','event-furniture-displays','Event furniture & displays'),
    ('events','gift-wrap-favors','Gift wrap & party favors'),
    ('events','event-signs-banners','Event signs & banners'))
INSERT INTO kioski.categories(market_id,template_key,name)
  SELECT m.id,s.template_key,s.name FROM seed s
  JOIN kioski.markets m ON m.market_group=s.market_group AND m.approved;

INSERT INTO kioski.schema_version VALUES (19);
\endif
COMMIT;
