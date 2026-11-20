# Adega

Adega is a Bittrees wine marketplace. Markets and categories live in
PostgreSQL and the storefront loads them in pages. Buyers and sellers can
arrange a sale in a private conversation. Checkout, shipping, and payment
custody are outside this release.

Sellers can list prices in supported local or international currencies,
Bitcoin, sats, or Ether. Cart totals are calculated separately for each
denomination.

The catalog includes 224 named regions in 38 countries. Each country and
named region has a browse page. Buyers can search by producer or wine and
filter by origin, type, vintage, grape, and sweetness. Wine origin and
seller location are independent.

Publish with a producer and vintage year (or non-vintage). Choose the wine’s
country and region, or choose **Other region** and enter a name. For CSV and
MCP imports, use the region slug or ID, respectively. For a custom region use
the existing `international` region and provide `origin_country` (an ISO
3166-1 alpha-2 code) and `origin` (the region name) in the wine details.
Listings already under International retain their original descriptions and
URLs. Optional details include grapes, appellation, sweetness, bottle size,
ABV and bottle count.

Sellers can add external contact details from **Sell → Seller contact
options**. Signed-in buyers can reveal the saved options on an active
listing. Clear a field and save to remove it. The settings are independent
of the seller’s sign-in email. The buyer cart opens Adega Chat first.

From an inbox conversation, sellers can block a buyer across their listings
and report a selected incoming message. The report queue is available to
authorized Adega moderators and includes the selected message and reason.
Email-authenticated accounts can turn on forwarding to the sign-in address.
Wallet accounts can verify a private forwarding address from the same inbox.
This address does not grant sign-in or roles. Forwarding shares the existing
outbound email quota. Messages are saved in chat even when email is unavailable.
Sellers can separately verify saved contact methods. Each proof applies to the
exact saved value and channel. Changing or clearing a value revokes its proof.

- **Social contact links.** Sellers can share WeChat IDs and Facebook, Instagram,
  or X profiles as contact options. Saved links can be shared without verification.
- **Self-serve social verification.** Once an approved provider app is
  configured, the seller saves their profile link and selects **Verify with
  Facebook**, **Verify with Instagram**, or **Verify with X**. The provider
  must confirm the exact saved profile before the badge appears. Facebook
  covers Pages the seller manages. Instagram covers professional accounts.
  Provider access tokens are used for the ownership check and are not stored.
  Adega uses its existing email and wallet sign-in.
  - Facebook uses `ADEGA_FACEBOOK_APP_ID`, `ADEGA_FACEBOOK_APP_SECRET`,
    and `ADEGA_META_GRAPH_VERSION`, with approved `pages_show_list` and
    `pages_read_engagement`. Register
    `https://adega.bittrees.org/api/social-verification/facebook/callback`.
  - Instagram uses `ADEGA_INSTAGRAM_APP_ID`, `ADEGA_INSTAGRAM_APP_SECRET`,
    and `ADEGA_META_GRAPH_VERSION`, with approved `instagram_business_basic`.
    Register `https://adega.bittrees.org/api/social-verification/instagram/callback`.
  - X uses `ADEGA_X_CLIENT_ID`, `ADEGA_X_CLIENT_SECRET`, and
    `ADEGA_X_PROFILE_VERIFY_DAILY_LIMIT` with `tweet.read users.read`.
    Register `https://adega.bittrees.org/api/social-verification/twitter/callback`.
    Enable it only within an approved X API spend allowance.
- **Telegram.** Configure `ADEGA_TELEGRAM_BOT_USERNAME` and
  `ADEGA_TELEGRAM_WEBHOOK_SECRET` and register the bot's webhook at
  `/api/seller-verification/telegram` with that secret and message updates.
  The seller opens the challenge link and starts a private chat with the bot
  from the exact saved username.
- **SMS and WhatsApp.** Configure `ADEGA_TWILIO_ACCOUNT_SID`,
  `ADEGA_TWILIO_API_KEY`, `ADEGA_TWILIO_API_SECRET`, and
  `ADEGA_PHONE_VERIFICATION_DAILY_LIMIT` for the approved Twilio account.
  Set `ADEGA_SMS_FROM` to the approved SMS sender number.
  Set `ADEGA_WHATSAPP_FROM` and `ADEGA_WHATSAPP_TEMPLATE` to the
  approved WhatsApp sender number and authentication template SID.
  Adega sends separate codes through the named channels.

## Local validation

Use Node 24 and PostgreSQL 16. Install the locked dependencies with `npm ci`.
Run `npm test` and `npm run build`. The test suite starts a disposable Postgres
instance over a private Unix socket, applies each migration twice, then exercises
the app as a restricted runtime role. Set `PG_BIN` to the PostgreSQL binary
directory if the binaries are outside PATH. Email and Roles responses in tests
are simulated. The tests use freshly generated wallets.

To use the UI locally, run the migration on an isolated local database, apply
the runtime grants to its test login, then run `npm run dev` with
`ADEGA_LOCAL_DATABASE_URL` pointing at that login. Open
`http://127.0.0.1:5173`. Local development enables wallet sign-in and leaves
email and Roles integrations disabled.

## Authority

| Account or authority | Access |
| --- | --- |
| Visitor | Browse and search public markets and active listings |
| Verified buyer | Contact a seller, read and reply in their own conversations |
| Seller profile | Manage listings owned by the account and read conversations for those listings |
| Adega catalog manager or wallet Admin | Hide or restore listings with an audit reason and a fresh signed Roles decision |
| Adega wallet Superadmin | Assign or revoke Admin from Adega, and prepare Superadmin requests for root Safe approval in TLD |

A verified identity creates a Adega account at first sign-in. Email and wallet
identities are separate unless the user arrives through the same verified
identity. A seller cannot assign roles, edit another seller's listing, or undo
moderation. Staff roles do not grant access to private conversations. Adega
stores session token digests, preserves original authentication time, and keeps
account identities out of public catalog responses.

## MCP agent access

Sign in and open **Account → Agent access**. Name the connection and choose
which of your capabilities to grant. Buyers and sellers can grant conversation
read and send access separately. Sellers can also grant access to manage and
publish their own listings.

Use the Streamable HTTP endpoint `https://adega.bittrees.org/api/mcp` in an
MCP client that supports a custom bearer token. Save the one-time token in the
client's secret store and send it in the `Authorization: Bearer` header to
Adega. The Bittrees MCP catalog provides tool discovery and passes no account
permission to Adega. The account owner can choose **7 days** or **Until revoked**
when creating a connection. Revoke either type from the same Adega page.

Read the current listing version before editing. Generate one UUID per new
draft or chat message and retain it for safe retries. Create the seller profile
and upload photos through the Adega site.

## Deployment

1. Confirm spending authorization for Adega on the existing Vercel and Neon
   accounts. Use a dedicated database or separate schema and a dedicated
   restricted login. The runtime login must have no privileges on Mercado
   or other application schemas. Never use an owner credential at runtime.
2. Apply the versioned migration and runtime grants with the authorized
   migration owner and the direct database connection.

   ```sh
   psql "$ADEGA_MIGRATION_URL" -f migrations/001_marketplace.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/002_category_templates.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/003_seller_contact.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/004_listing_workspace.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/005_listing_photo_bytes.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/006_listing_photo_ipfs.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/007_listing_tags.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/008_chat_safety.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/009_contact_email.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/010_seller_channel_verification.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/011_social_contact_proofs.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/012_listing_currencies.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/013_social_authorizations.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/014_listing_reports.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/015_vendor_ratings.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/016_delete_listing_drafts.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/017_market_directory.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/018_approved_markets.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/019_expand_approved_markets.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/020_vendor_profile_media.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/021_account_appearance.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/022_public_reports.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/023_chat_inbox.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/024_agent_access.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/025_wine_details.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/026_global_wine_regions.sql
   psql "$ADEGA_MIGRATION_URL" -f migrations/027_global_currencies.sql
   psql "$ADEGA_MIGRATION_URL" -v runtime_role=adega_runtime -f migrations/runtime-grants.sql
   for grants in migrations/[0-9]*_runtime_grants.sql; do
     psql "$ADEGA_MIGRATION_URL" -v runtime_role=adega_runtime -f "$grants"
   done
   ```

3. Start and finish the Mac checkout using `nasdev`. Publish the tested
   commit from NAS to `Bittrees-Technology/adega` with the reviewed upstream
   tip using `nasdev publish --repo CHECKOUT --branch main --expected SHA --release-approved`.
   Link only that repository to a separate project in the `bittrees-tech`
   Vercel team, with Node 24,
   the committed Vite settings, and a pooled `ADEGA_DATABASE_URL`. Bind
   `adega.bittrees.org` to that project. The API uses that hostname for
   cookie and origin checks. Enable native wallet sign-in for verified
   Ethereum externally owned accounts. For email sign-in, set
   `ADEGA_EMAIL_FROM` to `Adega <signin@bittrees.org>` and
   `ADEGA_EMAIL_API_KEY` to a Adega-specific Resend sending credential
   scoped to the verified `bittrees.org` domain. Set `ADEGA_EMAIL_DAILY_LIMIT`
   within the account's existing sending allowance (supported range 1 to 100).
4. Register client ID `adega`, origin `https://adega.bittrees.org`, and the
   exact callback `https://adega.bittrees.org/api/sso/callback` with the
   Roles issuer. The current issuer allowlist needs a reviewed change for
   this client. Use a dedicated Adega client secret and put only its digest
   in the broker registration. Enable shared sign-in after verifying both
   session directions and logout. The app can sign in locally while the broker
   registration is pending.
5. Register `adega.bittrees.org` in Roles and enroll the Adega project and
   catalog manager definition in TLD. Install a dedicated Adega request key,
   its matching public key in Roles, and the Roles decision public key in
   Adega. Root Safe approval is required for Superadmin appointments. Roles
   indexes finalized Admin and Superadmin events from the same registry.
   Admin and Superadmin both have moderation access. The Adega Catalog Manager
   role grants standalone moderation. A Adega Superadmin can prepare a wallet
   assignment for this role from Manage roles → Moderator.
   Verify an authorized production reviewer before setting
   `ADEGA_LISTING_FLAGS_ENABLED=1`. Signed-in users can then flag listings to
   hide them immediately. The private Moderation queue records decisions to
   clear flags or keep listings hidden. The public `/report` form sends listing
   and seller profile reports to the moderation queue without changing visibility.
   Decisions must apply to `ecosystem.adega` and `project:adega`. The
   Mercado scope and credentials are independent.
6. Check the Vercel production commit and build output against the NAS release.
   Check the domain and `GET /api/health`, then exercise sign-in, publish a
   test listing, exchange a private message between two test accounts, verify
   a third account is denied, and verify moderation only after enrollment.
   Pause the test listing afterward. Verify the release with the deploy owner.

For maintenance, a scoped migration operator can remove expired sessions,
challenges, and quota rows from the Adega schema. Schedule maintenance only
through an approved existing workflow. Preserve listings, accounts, messages,
and moderation history. If a release fails, roll back the Adega deployment
and retain the schema and data for reconciliation.

## Listing photos

Sellers signed in by email or Ethereum wallet can upload photos for their own
listings. Processed versions are stored in the existing Adega database.
Accept up to six JPEG, PNG, or WebP photos per listing, each no larger
than 3 MB and 40 megapixels. Images are oriented and re-encoded as WebP at
1600 and 480 pixels maximum edge without enlargement or embedded metadata.
Only the processed versions are stored. The app serves draft and unpublished
photos to their owner, and published photos only while the listing is visible.
The first ordered photo is the cover. Old unattached uploads are reclaimed
when the seller next uploads to the listing.

With a server-only `ADEGA_IPFS_ADD_TOKEN` for the Bittrees upload gateway,
publishing, editing, or resuming a visible listing also attempts to pin its
attached WebP versions. Failed pins leave the listing published and retry on
the next edit or resume. Buyer pages load known CIDs directly from the Bittrees
read gateway and use the existing photo endpoint on load failure. Public CIDs
may remain readable outside Adega after removal. Drafts and unattached uploads
are excluded. Existing published listings without CIDs use the database path
until their next edit or resume.
## Search discovery

The public homepage, market pages at `/markets/<slug>`, and active listings at
`/listings/<id>` return readable HTML, canonical URLs, and page-specific
metadata. Listing metadata uses public catalog fields and public photos only.
Cart and inbox entry points carry `noindex`. Existing query-string market and
listing links redirect to their canonical paths.

- `/robots.txt` advertises the sitemap and keeps API routes out of the crawl
  surface apart from public listing images.
- `/sitemap.xml` includes the nine localized homepages, the origins directory,
  and active, unmoderated listings. Countries, regions, and seller profiles enter
  the sitemap when at least one listing is publicly visible. Empty collections
  remain browsable with `noindex`. The sitemap splits as the catalog grows.
- `/llms.txt` describes the public marketplace and points to the same sitemap.
  Search and AI crawlers can also read the public HTML directly.

Submit `https://adega.bittrees.org/sitemap.xml` through the verified Google
Search Console property. Use URL Inspection to check the homepage and an active
listing, then review indexing coverage and Core Web Vitals once Google has
collected data. The homepage declares reciprocal `hreflang` links. Seller-written
listings keep a single canonical URL. Campaign parameters can stay on the
landing page while its canonical points to the clean homepage for that language.

For paid promotion, apply the [Google Ads alcohol policy](https://support.google.com/adspolicy/answer/6012382)
for the chosen markets and exclude users below the local purchase age. Use a
marketplace landing page for brand or seller recruitment campaigns. Use live
inventory for campaigns about buying wine. Adega listings offer seller contact
and have no online checkout. Keep Merchant Center feeds and purchase conversion
events out of the current classifieds workflow. Search Console measures organic
performance. Paid attribution needs a separately configured, consent-aware
measurement setup with an event that reflects the actual outcome, such as a
completed seller signup or first buyer inquiry.

Approved catalog: apply `migrations/018_approved_markets.sql` and `migrations/018_runtime_grants.sql` with the runtime role. The approved markets and categories are shared by all sellers; runtime catalog writes are revoked. Existing market/listing IDs and conversations are retained. Legacy drafts must select an approved market before saving or publishing. Header location filters apply to goods.
