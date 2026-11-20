\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(1120535361);
SELECT EXISTS (SELECT FROM adega.schema_version WHERE version=27) AS applied \gset
\if :applied
\echo Adega migration 027 already applied
\else
ALTER TABLE adega.listings
  DROP CONSTRAINT listings_currency_check,
  DROP CONSTRAINT listings_price_precision,
  ADD CONSTRAINT listings_currency_check CHECK (
    currency IN ('EUR','USD','GBP','AUD','BRL','CAD','CHF','CNY','HKD','INR','JPY','MXN','SGD',
      'AMD','ARS','CLP','CZK','DKK','GEL','HUF','ILS','KRW','MAD','MDL','NOK','NZD','PEN','PLN','RON',
      'SEK','TRY','UYU','ZAR','BTC','SATS','ETH')
  ),
  ADD CONSTRAINT listings_price_precision CHECK (
    price < CASE WHEN currency='SATS' THEN 10000000000000000 ELSE 10000000000 END AND
    scale(trim_scale(price)) <= CASE currency WHEN 'BTC' THEN 8 WHEN 'ETH' THEN 18
      WHEN 'SATS' THEN 0 WHEN 'JPY' THEN 0 WHEN 'CLP' THEN 0 WHEN 'KRW' THEN 0 ELSE 2 END
  );
INSERT INTO adega.schema_version VALUES (27);
\endif
COMMIT;
