\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM kioski.schema_version WHERE version=12) AS applied \gset
\if :applied
\echo Kioski migration 012 already applied
\else
ALTER TABLE kioski.listings ALTER COLUMN price TYPE numeric,
  DROP CONSTRAINT listings_currency_check,
  ADD CONSTRAINT listings_currency_check CHECK (
    currency IN ('EUR','USD','GBP','AUD','BRL','CAD','CHF','CNY','HKD','INR','JPY','MXN','SGD','BTC','SATS','ETH')
  ),
  ADD CONSTRAINT listings_price_precision CHECK (
    price < CASE WHEN currency='SATS' THEN 10000000000000000 ELSE 10000000000 END AND
    scale(trim_scale(price)) <= CASE currency WHEN 'BTC' THEN 8 WHEN 'ETH' THEN 18
      WHEN 'SATS' THEN 0 WHEN 'JPY' THEN 0 ELSE 2 END
  );
INSERT INTO kioski.schema_version VALUES (12);
\endif
COMMIT;
