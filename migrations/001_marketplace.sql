\set ON_ERROR_STOP on
BEGIN;
SELECT pg_advisory_xact_lock(1120535361);
CREATE SCHEMA IF NOT EXISTS adega;
REVOKE ALL ON SCHEMA adega FROM PUBLIC;
CREATE TABLE IF NOT EXISTS adega.schema_version (version integer PRIMARY KEY);
SELECT EXISTS (SELECT 1 FROM adega.schema_version WHERE version = 1) AS applied \gset
\if :applied
\echo Adega migration 001 already applied
\else
CREATE TABLE adega.accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identity text UNIQUE NOT NULL,
  seller_name text CHECK (char_length(seller_name) BETWEEN 2 AND 80),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE adega.sessions (
  hash text PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES adega.accounts,
  auth_time timestamptz NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_expiry ON adega.sessions (expires_at);
CREATE TABLE adega.challenges (
  hash text PRIMARY KEY,
  purpose text NOT NULL CHECK (purpose IN ('email','wallet')),
  identity text,
  proof_hash text,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0
);
CREATE INDEX challenges_expiry ON adega.challenges (expires_at);
CREATE TABLE adega.quotas (
  key text PRIMARY KEY,
  expires_at timestamptz NOT NULL,
  used integer NOT NULL
);
CREATE INDEX quotas_expiry ON adega.quotas (expires_at);
CREATE TABLE adega.markets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES adega.accounts,
  slug text UNIQUE NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 48),
  name text NOT NULL CHECK (length(name) BETWEEN 2 AND 80),
  description text NOT NULL CHECK (length(description) BETWEEN 2 AND 500),
  search tsvector GENERATED ALWAYS AS (to_tsvector('simple', name || ' ' || replace(slug,'-',' '))) STORED
);
CREATE INDEX markets_search ON adega.markets USING gin (search);
CREATE INDEX markets_owner ON adega.markets (owner_id, slug);
CREATE TABLE adega.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id uuid NOT NULL REFERENCES adega.markets,
  name text NOT NULL CHECK (length(name) BETWEEN 2 AND 80),
  UNIQUE (market_id, id)
);
CREATE UNIQUE INDEX categories_name ON adega.categories (market_id, lower(name));
CREATE INDEX categories_market ON adega.categories (market_id, id);
CREATE TABLE adega.listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES adega.accounts,
  market_id uuid NOT NULL,
  category_id uuid NOT NULL,
  title text NOT NULL CHECK (length(title) BETWEEN 2 AND 120),
  description text NOT NULL CHECK (length(description) BETWEEN 2 AND 3000),
  price numeric(12,2) NOT NULL CHECK (price >= 0),
  currency text NOT NULL CHECK (currency IN ('EUR','USD','GBP')),
  condition text NOT NULL CHECK (condition IN ('sealed','label-wear','original-case')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','sold')),
  moderated boolean NOT NULL DEFAULT false,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  position bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  search tsvector GENERATED ALWAYS AS (to_tsvector('simple',title || ' ' || description)) STORED,
  FOREIGN KEY (market_id, category_id) REFERENCES adega.categories (market_id,id),
  UNIQUE (id,seller_id)
);
CREATE INDEX listings_recent ON adega.listings (position DESC) WHERE status='active' AND NOT moderated;
CREATE INDEX listings_market ON adega.listings (market_id,position DESC) WHERE status='active' AND NOT moderated;
CREATE INDEX listings_category ON adega.listings (market_id,category_id,position DESC) WHERE status='active' AND NOT moderated;
CREATE INDEX listings_search ON adega.listings USING gin (search) WHERE status='active' AND NOT moderated;
CREATE INDEX listings_seller ON adega.listings (seller_id,position DESC);
CREATE TABLE adega.threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL,
  buyer_id uuid NOT NULL REFERENCES adega.accounts,
  seller_id uuid NOT NULL,
  CHECK (buyer_id <> seller_id),
  UNIQUE (listing_id,buyer_id),
  FOREIGN KEY (listing_id,seller_id) REFERENCES adega.listings (id,seller_id)
);
CREATE INDEX threads_buyer ON adega.threads (buyer_id,id DESC);
CREATE INDEX threads_seller ON adega.threads (seller_id,id DESC);
CREATE TABLE adega.messages (
  id uuid NOT NULL,
  thread_id uuid NOT NULL REFERENCES adega.threads,
  author_id uuid NOT NULL REFERENCES adega.accounts,
  body text NOT NULL CHECK (length(body) BETWEEN 2 AND 2000),
  PRIMARY KEY (author_id,id),
  sequence bigint GENERATED ALWAYS AS IDENTITY,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_thread ON adega.messages (thread_id,sequence DESC);
CREATE TABLE adega.moderation_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid NOT NULL REFERENCES adega.accounts,
  listing_id uuid NOT NULL REFERENCES adega.listings,
  hidden boolean NOT NULL,
  reason text NOT NULL CHECK (length(reason) BETWEEN 2 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO adega.schema_version VALUES (1);
\endif
COMMIT;
