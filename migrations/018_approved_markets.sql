\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM kioski.schema_version WHERE version=18) AS applied \gset
\if :applied
\echo Kioski migration 018 already applied
\else
ALTER TABLE kioski.markets ADD COLUMN approved boolean NOT NULL DEFAULT false;
ALTER TABLE kioski.markets ADD CONSTRAINT approved_market_group CHECK (NOT approved OR market_group IN ('home','electronics','personal','mobility','creative','business'));
CREATE UNIQUE INDEX markets_approved_group ON kioski.markets (market_group) WHERE approved;
-- Reserved non-login identity owns the fixed catalog; it receives no role or session.
INSERT INTO kioski.accounts(identity) VALUES ('system:kioski:markets') ON CONFLICT(identity) DO NOTHING;
WITH seed(market_group,slug,name) AS (VALUES
    ('home','home-living','Home & living'),
    ('electronics','electronics-media','Electronics & media'),
    ('personal','fashion-family','Fashion & family'),
    ('mobility','sports-mobility','Sports & mobility'),
    ('creative','art-collectibles','Art & collectibles'),
    ('business','business-materials','Business & materials'))
INSERT INTO kioski.markets(owner_id,market_group,slug,name,description,approved)
  SELECT a.id,s.market_group,s.slug,s.name,s.name||' on Kioski.',true FROM seed s
  CROSS JOIN kioski.accounts a WHERE a.identity='system:kioski:markets'
  ON CONFLICT(slug) DO NOTHING;
DO $$ BEGIN
  IF (SELECT count(*) FROM kioski.markets m JOIN kioski.accounts a ON a.id=m.owner_id
    WHERE m.approved AND a.identity='system:kioski:markets')<>6 THEN
    RAISE EXCEPTION 'Approved market enrollment blocked by a reserved address conflict';
  END IF;
END $$;
WITH seed(market_group,template_key,name) AS (VALUES
    ('home','home-garden','Home & Garden'),
    ('home','furniture','Furniture'),
    ('home','appliances','Appliances'),
    ('home','kitchen-dining','Kitchen & Dining'),
    ('home','lighting','Lighting'),
    ('home','plants-seeds','Plants & Seeds'),
    ('electronics','electronics','Electronics'),
    ('electronics','computers','Computers'),
    ('electronics','phones-tablets','Phones & Tablets'),
    ('electronics','cameras-audio','Cameras & Audio'),
    ('electronics','books-media','Books & Media'),
    ('electronics','video-games-consoles','Video Games & Consoles'),
    ('personal','fashion-accessories','Fashion & Accessories'),
    ('personal','jewelry-watches','Jewelry & Watches'),
    ('personal','beauty-care','Beauty & Personal Care'),
    ('personal','baby-kids','Baby & Kids'),
    ('personal','toys-games','Toys & Games'),
    ('personal','pet-supplies','Pet Supplies'),
    ('personal','luggage-travel','Luggage & Travel'),
    ('mobility','auto-parts','Auto Parts & Accessories'),
    ('mobility','bikes-mobility','Bicycles & Mobility'),
    ('mobility','sports-outdoors','Sports & Outdoors'),
    ('creative','art-collectibles','Art & Collectibles'),
    ('creative','handmade-goods','Handmade Goods'),
    ('creative','vintage-antiques','Vintage & Antiques'),
    ('creative','craft-supplies','Craft Supplies'),
    ('creative','sewing-textiles','Sewing & Textiles'),
    ('creative','music-instruments','Music & Instruments'),
    ('creative','vinyl-records','Vinyl Records'),
    ('business','office-business','Office & Business'),
    ('business','tools-diy','Tools & DIY'),
    ('business','building-materials','Building Materials'))
INSERT INTO kioski.categories(market_id,template_key,name)
  SELECT m.id,s.template_key,s.name FROM seed s JOIN kioski.markets m ON m.market_group=s.market_group AND m.approved;
-- Existing markets, drafts, listings and conversations remain unchanged.
INSERT INTO kioski.schema_version VALUES (18);
\endif
COMMIT;
