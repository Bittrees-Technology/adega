import assert from 'node:assert/strict';
import {generateKeyPairSync, randomUUID, sign} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'node:test';
import {privateKeyToAccount, generatePrivateKey} from 'viem/accounts';
import {createSiweMessage} from 'viem/siwe';
import pg from 'pg';
import sharp from 'sharp';
import {createApp} from '../lib/app.mjs';
import {discovery} from '../lib/discovery.mjs';
import {ecosystemDecisionMessage} from '../shared/ecosystem-authority.mjs';
import {categoryLabel, categoryTemplates} from '../shared/category-templates.mjs';
import {ipfsPhotoUrl} from '../shared/listing-media.mjs';
import {listingTagLabel} from '../shared/listing-tags.mjs';
import {pkce} from '../shared/sso/client.mjs';

const origin = 'https://adega.bittrees.org';
const pgBin = process.env.PG_BIN || '';
const dbTool = (name, args, options = {}) =>
  execFileSync(pgBin ? join(pgBin, name) : name, args, {encoding: 'utf8', ...options});
const migration = 'migrations/001_marketplace.sql';

test('Adega marketplace runs against real Postgres with restricted runtime grants', async t => {
  const dir = mkdtempSync('/tmp/adega-test-');
  const data = join(dir, 'data');
  const owner = process.env.USER || process.env.LOGNAME;
  const db = ['-h', dir, '-U', owner, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'];
  let started = false;
  let pool;
  try {
    dbTool('initdb', ['-D', data, '-U', owner, '-A', 'trust', '--encoding=UTF8', '--no-locale']);
    dbTool('pg_ctl', ['-D', data, '-l', join(dir, 'server.log'), '-o', "-c listen_addresses='' -k " + dir, '-w', 'start']);
    started = true;
    dbTool('psql', [...db, '-f', migration]);
    assert.match(dbTool('psql', [...db, '-f', migration]), /already applied/);
    dbTool('psql', [...db, '-c', 'CREATE ROLE adega_test LOGIN; CREATE SCHEMA mercado_fixture; CREATE TABLE mercado_fixture.private_data (value text);']);
    const categoryMigration = 'migrations/002_category_templates.sql';
    dbTool('psql', [...db, '-c', `WITH a AS (
      INSERT INTO adega.accounts(identity) VALUES ('legacy@example.org') RETURNING id
    ), m AS (
      INSERT INTO adega.markets(owner_id,slug,name,description)
        SELECT id,'legacy','Legacy market','Preexisting market' FROM a RETURNING id
    ) INSERT INTO adega.categories(market_id,name) SELECT id,'Custom label' FROM m`]);
    dbTool('psql', [...db, '-f', categoryMigration]);
    assert.match(dbTool('psql', [...db, '-f', categoryMigration]), /already applied/);
    const contactMigration = 'migrations/003_seller_contact.sql';
    dbTool('psql', [...db, '-f', contactMigration]);
    assert.match(dbTool('psql', [...db, '-f', contactMigration]), /already applied/);
    const listingsMigration='migrations/004_listing_workspace.sql';
    dbTool('psql',[...db,'-f',listingsMigration]);
    assert.match(dbTool('psql',[...db,'-f',listingsMigration]),/already applied/);
    const photoMigration = 'migrations/005_listing_photo_bytes.sql';
    dbTool('psql',[...db,'-f',photoMigration]);
    assert.match(dbTool('psql',[...db,'-f',photoMigration]),/already applied/);
    const ipfsMigration = 'migrations/006_listing_photo_ipfs.sql';
    dbTool('psql',[...db,'-f',ipfsMigration]);
    assert.match(dbTool('psql',[...db,'-f',ipfsMigration]),/already applied/);
    const tagsMigration = 'migrations/007_listing_tags.sql';
    dbTool('psql',[...db,'-f',tagsMigration]);
    assert.match(dbTool('psql',[...db,'-f',tagsMigration]),/already applied/);
    const safetyMigration = 'migrations/008_chat_safety.sql';
    dbTool('psql',[...db,'-f',safetyMigration]);
    assert.match(dbTool('psql',[...db,'-f',safetyMigration]),/already applied/);
    const contactEmailMigration = 'migrations/009_contact_email.sql';
    dbTool('psql',[...db,'-f',contactEmailMigration]);
    assert.match(dbTool('psql',[...db,'-f',contactEmailMigration]),/already applied/);
    const sellerVerificationMigration = 'migrations/010_seller_channel_verification.sql';
    dbTool('psql',[...db,'-f',sellerVerificationMigration]);
    assert.match(dbTool('psql',[...db,'-f',sellerVerificationMigration]),/already applied/);
    const socialMigration = 'migrations/011_social_contact_proofs.sql';
    dbTool('psql',[...db,'-f',socialMigration]);
    assert.match(dbTool('psql',[...db,'-f',socialMigration]),/already applied/);
    const currenciesMigration = 'migrations/012_listing_currencies.sql';
    dbTool('psql',[...db,'-c',`INSERT INTO adega.listings
      (seller_id,market_id,category_id,title,description,price,currency,condition,status)
      SELECT m.owner_id,m.id,c.id,'Legacy price fixture','Legacy price fixture',4999999999.99,'EUR','label-wear','paused'
      FROM adega.markets m JOIN adega.categories c ON c.market_id=m.id WHERE m.slug='legacy'`]);
    dbTool('psql',[...db,'-f',currenciesMigration]);
    assert.match(dbTool('psql',[...db,'-f',currenciesMigration]),/already applied/);
    assert.equal(dbTool('psql',[...db,'-At','-c',
      "SELECT price::text||' '||currency FROM adega.listings WHERE title='Legacy price fixture'"]).trim(),
      '4999999999.99 EUR');
    const authorizationMigration = 'migrations/013_social_authorizations.sql';
    dbTool('psql',[...db,'-f',authorizationMigration]);
    assert.match(dbTool('psql',[...db,'-f',authorizationMigration]),/already applied/);
    const listingReportMigration = 'migrations/014_listing_reports.sql';
    dbTool('psql',[...db,'-f',listingReportMigration]);
    assert.match(dbTool('psql',[...db,'-f',listingReportMigration]),/already applied/);
    dbTool('psql',[...db,'-c',"UPDATE adega.accounts SET seller_name='Legacy vendor' WHERE identity='legacy@example.org'"]);
    const vendorMigration = 'migrations/015_vendor_ratings.sql';
    dbTool('psql',[...db,'-f',vendorMigration]);
    assert.match(dbTool('psql',[...db,'-f',vendorMigration]),/already applied/);
    const deleteDraftMigration = 'migrations/016_delete_listing_drafts.sql';
    dbTool('psql',[...db,'-f',deleteDraftMigration]);
    assert.match(dbTool('psql',[...db,'-f',deleteDraftMigration]),/already applied/);
    dbTool('psql',[...db,'-f','migrations/017_market_directory.sql']);
    assert.match(dbTool('psql',[...db,'-f','migrations/017_market_directory.sql']),/already applied/);
    dbTool('psql',[...db,'-f','migrations/018_approved_markets.sql']);
    assert.match(dbTool('psql',[...db,'-f','migrations/018_approved_markets.sql']),/already applied/);
    const expandedMarketsMigration = 'migrations/019_expand_approved_markets.sql';
    dbTool('psql', [...db, '-f', expandedMarketsMigration]);
    assert.match(dbTool('psql', [...db, '-f', expandedMarketsMigration]), /already applied/);
    const profileMediaMigration = 'migrations/020_vendor_profile_media.sql';
    dbTool('psql', [...db, '-f', profileMediaMigration]);
    assert.match(dbTool('psql', [...db, '-f', profileMediaMigration]), /already applied/);
    const appearanceMigration = 'migrations/021_account_appearance.sql';
    dbTool('psql', [...db, '-f', appearanceMigration]);
    assert.match(dbTool('psql', [...db, '-f', appearanceMigration]), /already applied/);
    const publicReportsMigration = 'migrations/022_public_reports.sql';
    dbTool('psql', [...db, '-f', publicReportsMigration]);
    assert.match(dbTool('psql', [...db, '-f', publicReportsMigration]), /already applied/);
    const chatInboxMigration = 'migrations/023_chat_inbox.sql';
    dbTool('psql', [...db, '-f', chatInboxMigration]);
    assert.match(dbTool('psql', [...db, '-f', chatInboxMigration]), /already applied/);
    const agentAccessMigration = 'migrations/024_agent_access.sql';
    dbTool('psql', [...db, '-f', agentAccessMigration]);
    assert.match(dbTool('psql', [...db, '-f', agentAccessMigration]), /already applied/);
    const wineMigration = 'migrations/025_wine_details.sql';
    dbTool('psql', [...db, '-f', wineMigration]);
    assert.match(dbTool('psql', [...db, '-f', wineMigration]), /already applied/);
    for (const migration of ['026_global_wine_regions','027_global_currencies']) {
      const file = 'migrations/'+migration+'.sql';
      dbTool('psql', [...db, '-f', file]);
      assert.match(dbTool('psql', [...db, '-f', file]), /already applied/);
    }
    dbTool('psql', [...db, '-v', 'runtime_role=adega_test', '-f', 'migrations/runtime-grants.sql']);
    dbTool('psql', [...db, '-v', 'runtime_role=adega_test', '-f', 'migrations/025_runtime_grants.sql']);
    pool = new pg.Pool({host: dir, database: 'postgres', user: 'adega_test', max: 4});
    const sql = async (strings, ...values) => {
      const query = strings.reduce((text, piece, index) => text + (index ? '$' + index : '') + piece, '');
      return (await pool.query(query, values)).rows;
    };
    const template = readFileSync('index.html', 'utf8');
    const discover = path => discovery(sql, new URL(path, origin), () => template);
    const keys = generateKeyPairSync('ed25519');
    const rolesRequestKey = generateKeyPairSync('ed25519');
    const wallet = () => privateKeyToAccount(generatePrivateKey());
    const sellerWallet = wallet(), buyerWallet = wallet(), strangerWallet = wallet();
    let authority = 'absent';
    const pinned = [];
    let pinUnavailable = true;
    const mockCid = 'bafkreifql7zx5tfo4mns6t6zgajvxagyg7feo6s2h2oilzpc7bclbd2uaa';
    const pinToken = 'synthetic-adega-pin-token-for-tests';
    let code;
    const forwarded = [];
    const phoneProofs = {};
    const telegramSecret = 'synthetic-secret-for-telegram-testing';
    let xUsername = 'wrong_handle';
    let xCodeChallenge;
    let facebookTasks = ['ANALYZE'];
    let tokenRequests = 0;
    const authTime = Date.now() - 90000;
    const app = createApp({sql, origin, env: {
      ADEGA_WALLET_ENABLED: '1', ADEGA_EMAIL_API_KEY: 'synthetic-resend-key', ADEGA_EMAIL_FROM: 'Adega <signin@bittrees.org>',
      ADEGA_EMAIL_DAILY_LIMIT: '20', ADEGA_ROLES_ENABLED: '1', ADEGA_LISTING_FLAGS_ENABLED: '1', BITTREES_SSO_ENABLED: '1',
      BITTREES_SSO_CLIENT_SECRET: 'test-credentials-for-fixture-only',
      ADEGA_TWILIO_ACCOUNT_SID:'AC'+'1'.repeat(32),ADEGA_TWILIO_API_KEY:'SK'+'2'.repeat(32),
      ADEGA_TWILIO_API_SECRET:'synthetic-key',ADEGA_PHONE_VERIFICATION_DAILY_LIMIT:'5',
      ADEGA_SMS_FROM:'+12025550100',ADEGA_WHATSAPP_FROM:'+12025550101',
      ADEGA_WHATSAPP_TEMPLATE:'HX'+'3'.repeat(32),
      ADEGA_TELEGRAM_BOT_USERNAME:'AdegaProofBot',ADEGA_TELEGRAM_WEBHOOK_SECRET:telegramSecret,
      ADEGA_META_GRAPH_VERSION:'v25.0',ADEGA_FACEBOOK_APP_ID:'fixture-fb',ADEGA_FACEBOOK_APP_SECRET:'fixture-fb-secret',
      ADEGA_INSTAGRAM_APP_ID:'fixture-ig',ADEGA_INSTAGRAM_APP_SECRET:'fixture-ig-secret',
      ADEGA_X_CLIENT_ID:'fixture-x',ADEGA_X_CLIENT_SECRET:'fixture-x-secret',ADEGA_X_PROFILE_VERIFY_DAILY_LIMIT:'5',
      ADEGA_IPFS_ADD_TOKEN: pinToken,
      ROLES_FEED_SUBJECT_SECRET: 'synthetic-opaque-subject-secret-for-tests',
      ROLES_ECOSYSTEM_REQUEST_PRIVATE_KEY: rolesRequestKey.privateKey.export({format: 'pem', type: 'pkcs8'}),
      ROLES_ECOSYSTEM_DECISION_PUBLIC_KEY: keys.publicKey.export({format: 'pem', type: 'spki'})
    }, fetcher: async (url, options) => {
      if (url.startsWith('https://ipfs-api.nftfactory.org/')) {
        assert.equal(options.headers.Authorization, 'Bearer ' + pinToken);
        assert.equal(options.redirect,'error');
        assert.equal(new URL(url).searchParams.get('pin'),'true');
        const files=options.body.getAll('file');
        pinned.push(files.map(file=>file.name));
        for (const file of files) {
          const metadata=await sharp(Buffer.from(await file.arrayBuffer())).metadata();
          assert.equal(metadata.format,'webp');
          for (const field of ['exif','xmp','iptc','icc']) assert.equal(metadata[field],undefined,field);
        }
        if (pinUnavailable) return new Response('',{status:503});
        return new Response(files.map(file=>JSON.stringify({Name:file.name,Hash:mockCid})).join('\n'));
      }
      if (url === 'https://api.resend.com/emails') {
        assert.equal(options.headers.authorization, 'Bearer synthetic-resend-key');
        const email = JSON.parse(options.body);
        assert.equal(email.from, 'Adega <signin@bittrees.org>');
        if (options.headers['idempotency-key']) {
          forwarded.push(email);
          return Response.json({id:'synthetic-forward'});
        }
        assert.ok(['O seu código de acesso ao Adega','Verify an email address on Adega'].includes(email.subject));
        code = email.text.match(/\b[0-9]{8}\b/)[0];
        return Response.json({id: 'synthetic'});
      }
      if (url.startsWith('https://api.twilio.com/')) {
        assert.equal(url,'https://api.twilio.com/2010-04-01/Accounts/AC'+'1'.repeat(32)+'/Messages.json');
        const fields = options.body;
        if (fields.get('To').startsWith('whatsapp:')) {
          assert.equal(fields.get('To'),'whatsapp:+12025550123');
          assert.equal(fields.get('From'),'whatsapp:+12025550101');
          assert.equal(fields.get('ContentSid'),'HX'+'3'.repeat(32));
          phoneProofs.whatsapp=JSON.parse(fields.get('ContentVariables'))['1'];
        } else {
          assert.equal(fields.get('To'),'+12025550124');
          assert.equal(fields.get('From'),'+12025550100');
          phoneProofs.sms=fields.get('Body').match(/\d{8}/)[0];
        }
        return Response.json({sid:'synthetic-message'},{status:201});
      }
      if (url==='https://api.x.com/2/oauth2/token') {
        tokenRequests++;
        const verifier = options.body.get('code_verifier');
        assert.equal(pkce(verifier),xCodeChallenge);
        assert.equal(options.body.get('redirect_uri'),origin+'/api/social-verification/twitter/callback');
        return Response.json({access_token:'synthetic-x'});
      }
      if (url==='https://api.x.com/2/users/me') {
        assert.equal(options.headers.authorization,'Bearer synthetic-x');
        return Response.json({data:{id:'1',username:xUsername}});
      }
      if (url==='https://api.instagram.com/oauth/access_token') {
        assert.equal(options.body.get('redirect_uri'),origin+'/api/social-verification/instagram/callback');
        return Response.json({access_token:'synthetic-ig'});
      }
      if (url==='https://graph.instagram.com/v25.0/me?fields=user_id,username') {
        assert.equal(options.headers.authorization,'Bearer synthetic-ig');
        return Response.json({user_id:'2',username:'shop.inst'});
      }
      if (url.startsWith('https://graph.facebook.com/v25.0/oauth/access_token?')) {
        assert.equal(new URL(url).searchParams.get('redirect_uri'),origin+'/api/social-verification/facebook/callback');
        return Response.json({access_token:'synthetic-fb'});
      }
      if (url.startsWith('https://graph.facebook.com/v25.0/me/accounts?')) {
        assert.equal(options.headers.authorization,'Bearer synthetic-fb');
        return Response.json({data:[{id:'12345',tasks:facebookTasks}]});
      }
      if (url.endsWith('/api/sso/redeem')) {
        const {client_id, code_verifier, redirect_uri} = JSON.parse(options.body);
        assert.equal(client_id, 'adega');
        assert.equal(redirect_uri, origin + '/api/sso/callback');
        assert.match(code_verifier, /^[A-Za-z0-9_-]{43}$/);
        return Response.json({issuer: 'https://roles.bittrees.org', audience: client_id,
          identity: 'shared@example.org', auth_time: authTime});
      }
      assert.equal(url, 'https://roles.bittrees.org/api/authority/ecosystem-decision');
      if (authority === 'absent') return Response.json({}, {status: 503});
      const {request} = JSON.parse(options.body);
      assert.equal(request.project, 'adega');
      assert.equal(request.source, 'adega.bittrees.org');
      const checkedAt = Date.now() - (authority === 'expired' ? 6000 : 0);
      const decision = {version: 1, issuer: 'https://roles.bittrees.org',
        audience: authority === 'mercado' ? 'mercado.bittrees.org' : 'adega.bittrees.org',
        request, checkedAt, expiresAt: checkedAt + 5000, requiresPrivateOwnership: true,
        authoritative: true, enrolled: true, actions: ['role.catalog-manager']};
      if (authority === 'superadmin') {
        decision.actions = ['project.admin'];
        decision.administration = {project:'adega',model:'ecosystem',status:'current',roles:['superadmin','admin']};
      }
      const signature = sign(null, Buffer.from(ecosystemDecisionMessage(decision)), keys.privateKey).toString('base64');
      return Response.json({decision, signature});
    }});
    const client = (ip) => {
      const jar = new Map();
      return async (route, body, expected = 200, overrides = {}) => {
        const headers = new Headers({'x-vercel-forwarded-for': ip});
        for (const [key, value] of Object.entries(overrides)) headers.set(key, value);
        headers.set('cookie', [...jar].map(pair => pair.join('=')).join('; '));
        if (body !== undefined) {
          if (!headers.has('origin')) headers.set('origin', origin);
          if (!headers.has('content-type')) headers.set('content-type', 'application/json');
        }
        const response = await app(new Request(origin + '/api/' + route, {
          method: body === undefined ? 'GET' : 'POST', headers,
          body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body)
        }));
        for (const cookie of response.headers.getSetCookie()) {
          const [name, value] = cookie.split(';')[0].split('=');
          if (value) jar.set(name, value);
          else jar.delete(name);
        }
        const value = response.status === 303 ? null : response.headers.get('content-type')==='image/webp'
          ? Buffer.from(await response.arrayBuffer()) : await response.json();
        assert.equal(response.status, expected, route + ': ' + JSON.stringify(value));
        assert.match(response.headers.get('cache-control'), /no-store/);
        return {value, response};
      };
    };
    const anon = client('192.0.2.1'), seller = client('192.0.2.2'), buyer = client('192.0.2.3'),
      stranger = client('192.0.2.4'), email = client('192.0.2.5'), shared = client('192.0.2.6');
    async function signIn(c, signer) {
      const {value: challenge, response} = await c('auth/nonce', {});
      assert.match(response.headers.get('set-cookie'), /__Host-adega-wallet=.*HttpOnly.*Secure/);
      const message = createSiweMessage({address: signer.address, domain: challenge.domain, uri: challenge.uri,
        nonce: challenge.nonce, version: '1', chainId: 1, issuedAt: new Date(challenge.issuedAt), statement: 'Sign in to Adega.'});
      const signature = await signer.signMessage({message});
      await c('auth/wallet', {message: message.replace('adega.bittrees.org', 'mercado.bittrees.org'), signature}, 401);
      const signed = await c('auth/wallet', {message, signature});
      assert.match(signed.response.headers.get('set-cookie'), /__Host-adega=.*HttpOnly.*SameSite=Lax.*Secure/);
      await c('auth/wallet', {message, signature}, 401);
    }
    await t.test('schema grants, session privacy, origin and authentication proofs', async () => {
      await assert.rejects(pool.query('SELECT * FROM mercado_fixture.private_data'), {code: '42501'});
      await assert.rejects(pool.query('UPDATE adega.schema_version SET version=5'), {code: '42501'});
      await anon('health');
      assert.equal((await anon('session')).value.account, null);
      assert.equal((await anon('session')).value.photos, true);
      assert.deepEqual((await anon('session')).value.signIn, {wallet: true, email: true});
      await anon('listings', {fake: true}, 401);
      await anon('auth/nonce', {}, 403, {origin: 'https://mercado.bittrees.org'});
      await anon('auth/nonce', {}, 403, {'sec-fetch-site': 'cross-site'});
      await anon('auth/nonce', {}, 415, {'content-type': 'text/plain'});
      await anon('auth/nonce', {payload: 'x'.repeat(16385)}, 413);
      await signIn(seller, sellerWallet);
      await signIn(buyer, buyerWallet);
      await signIn(stranger, strangerWallet);
      await buyer('listings', {}, 403);
      const issued = (await email('auth/email', {email: 'buyer@example.org', locale: 'pt-PT'})).value;
      await email('auth/verify-email', {challenge: issued.challenge, code: code === '00000000' ? '11111111' : '00000000'}, 401);
      await email('auth/verify-email', {...issued, code});
      await email('auth/verify-email', {...issued, code}, 401);
      assert.equal((await email('roles/access')).value.admin, false);
      assert.equal((await email('roles/access')).value.moderation, false);
      await email('roles/change', {role:'admin',action:'revoke',wallet:strangerWallet.address}, 403);
      await email('auth/logout', {});
      assert.equal((await email('session')).value.account, null);
      assert.equal((await email('sso/status')).value.action, null);
      const start = await shared('sso/start?mode=resume&return_to=//another.example', undefined, 303);
      const state = new URL(start.response.headers.get('location')).searchParams.get('state');
      const finished = await shared('sso/callback?state=' + state + '&code=synthetic', undefined, 303);
      assert.equal(finished.response.headers.get('location'), origin + '/');
      assert.deepEqual((await shared('session')).value.account, {seller_name: null});
      const [record] = await sql`SELECT s.auth_time FROM adega.sessions s JOIN adega.accounts a
        ON a.id=s.account_id WHERE a.identity='shared@example.org'`;
      assert.equal(record.auth_time.getTime(), authTime);
    });

    await t.test('appearance preferences persist per account without a seller profile', async () => {
      const route = 'settings/appearance';
      await anon(route, {appearance:'dark'}, 401);
      await buyer(route, {appearance:'dark'}, 403, {origin:'https://example.org'});
      await buyer(route, {appearance:'unknown'}, 400);
      assert.equal((await buyer('session')).value.account.appearance, undefined);
      assert.deepEqual((await buyer(route, {appearance:'dark', account:strangerWallet.address})).value, {appearance:'dark'});
      assert.equal((await buyer('session')).value.account.appearance, 'dark');
      assert.equal((await stranger('session')).value.account.appearance, undefined);
      const freshSession = client('192.0.2.88');
      await signIn(freshSession, buyerWallet);
      assert.equal((await freshSession('session')).value.account.appearance, 'dark');
      await freshSession(route, {appearance:'system'});
      assert.equal((await buyer('session')).value.account.appearance, 'system');
    });

    let market, category, listing;
    const details = {title: 'Douro Reserva', description: 'A Douro red with a mineral finish.',
      price: '125.00', currency: 'EUR', condition: 'label-wear',wine:{producer:'Fixture Cellar',vintage:'2019',grapes:'Touriga Nacional',sweetness:'dry',volume:'750',abv:'13.5'}};
    await t.test('seller accounts, approved markets, indexed browse and listing ownership', async () => {
      const legacy = (await anon('market?slug=legacy')).value;
      const legacyCategory = (await anon('categories?market=' + legacy.id)).value.items[0];
      assert.equal(legacyCategory.template_key, null);
      assert.equal(categoryLabel(legacyCategory.name, legacyCategory.template_key, 'pt-PT'), 'Custom label');
      await seller('seller', {name: 'Fixture Wine Shop'});
      await stranger('seller', {name: 'Another Shop'});
      const directory = (await anon('wine-regions')).value;
      assert.equal(directory.countries.length,38);
      assert.equal(directory.regions.filter(entry=>entry.origin_country).length,224);
      assert(directory.regions.some(entry=>entry.slug==='international'&&!entry.origin_country));
      const approved = (await anon('markets?origin_country=PT')).value.items;
      assert.equal(approved.length,14);
      assert(approved.every(m => m.approved && m.origin_country==='PT' && m.country===null));
      for (const entry of approved) {
        const categories = (await anon('categories?market=' + entry.id)).value.items;
        assert.deepEqual(categories.map(c=>c.template_key).sort(),Object.keys(categoryTemplates).sort());
      }
      market=approved.find(m=>m.market_group==='douro');
      assert.deepEqual((await seller('my-markets?id='+market.id)).value.items,[]);
      assert.deepEqual((await stranger('my-markets?id='+market.id)).value.items,[]);
      await anon('my-markets?id='+market.id,undefined,401);
      assert.equal((await anon('market?slug=douro')).value.id,market.id);
      assert.equal((await anon('markets?q=douro')).value.items[0].id,market.id);
      await seller('markets',{slug:'tools',name:'Tools',description:'Custom marketplace'},403);
      await stranger('categories',{market:market.id,name:'Owned category'},403);
      await seller('categories',{market:market.id,template:'red'},403);
      await seller('update-market',{...market,name:'Changed'},403);
      await assert.rejects(pool.query("UPDATE adega.markets SET approved=true WHERE slug='legacy'"),{code:'42501'});
      await assert.rejects(pool.query("INSERT INTO adega.categories(market_id,name) VALUES ($1,'Unapproved')",[market.id]),{code:'42501'});
      category=(await anon('categories?market='+market.id)).value.items.find(c=>c.template_key==='red');
      assert.equal(category.name,'Red');
      assert.equal(categoryLabel(category.name,category.template_key,'pt-PT'),'Tinto');
      const another=approved.find(m=>m.market_group==='dao');
      const vinyl=(await anon('categories?market='+another.id)).value.items.find(c=>c.template_key==='sparkling');
      assert.equal(categoryLabel(vinyl.name,vinyl.template_key,'zh-CN'),'起泡葡萄酒');
      await seller('listings',{...details,market:legacy.id,category:legacyCategory.id},400);
      await seller('listings', {...details, market: another.id, category: category.id}, 400);
      await seller('listings', {...details, price: '5e2', market: market.id, category: category.id}, 400);
      listing = (await seller('listings', {...details, market: market.id, category: category.id, seller_id: randomUUID()}, 201)).value;
      const card = (await anon('listing?id=' + listing.id)).value;
      assert.equal(card.category_template, 'red');
      assert.deepEqual(card.wine,details.wine);
      assert.equal(card.origin_country,'PT');
      assert.equal(card.country,null);
      assert.equal((await anon('listings?region=douro&vintage=2019&grape=Touriga&sweetness=dry')).value.items[0].id,listing.id);
      assert.deepEqual((await anon('listings?region=dao&vintage=2019')).value.items,[]);
      assert.deepEqual((await anon('listings?region=douro&vintage=nv')).value.items,[]);
      await seller('listings',{...details,market:market.id,category:category.id,wine:{...details.wine,vintage:'3020'}},400);
      assert.equal(card.seller_name, 'Fixture Wine Shop');
      assert.equal(card.seller_id, undefined);
      assert.equal(card.identity, undefined);
      const publicPath = '/listings/' + listing.id;
      const page = await discover(publicPath);
      assert.equal(page.status, 200);
      const markup = await page.text();
      assert.ok(markup.includes('<link rel="canonical" href="' + origin + publicPath + '">'));
      assert.ok(markup.includes('<h1>Douro Reserva</h1>'));
      assert.ok(markup.includes('A Douro red with a mineral finish.'));
      const product = JSON.parse(markup.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
      assert.equal(product['@type'], 'Product');
      assert.equal(product.offers.price, '125.00');
      assert.equal(product.offers.priceCurrency, 'EUR');
      assert.ok(product.additionalProperty.some(detail=>detail.name==='Grape varieties' && detail.value==='Touriga Nacional'));
      assert.equal((await discover('/?listing=' + listing.id)).headers.get('location'), origin + publicPath);
      assert.equal((await discover('/?market=douro')).headers.get('location'), origin + '/markets/douro');
      const marketPage = await discover('/markets/douro');
      assert.equal(marketPage.headers.get('x-robots-tag'),null);
      assert.ok((await marketPage.text()).includes('href="' + publicPath + '"'));
      const emptyCountry = await discover('/countries/fr');
      assert.equal(emptyCountry.status,200);
      assert.equal(emptyCountry.headers.get('x-robots-tag'),'noindex');
      assert.match(await emptyCountry.text(),/No wines listed here yet/);
      const origins = await discover('/origins');
      assert.equal(origins.headers.get('x-robots-tag'),null);
      assert.match(await origins.text(),/href="\/countries\/pt">Portugal<\/a>/);
      assert.match(await (await discover('/')).text(), /<h1>A world of wine<\/h1>/);
      const sitemap = await discover('/sitemap.xml');
      const publicUrls = await sitemap.text();
      assert.ok(publicUrls.includes(origin + publicPath));
      assert.ok(publicUrls.includes(origin + '/countries/pt'));
      assert.ok(!publicUrls.includes(origin + '/countries/fr'));
      assert.ok(publicUrls.includes(origin + '/?lang=pt-PT'));
      assert.ok(publicUrls.includes(origin + '/origins'));
      assert.ok(publicUrls.includes(origin + '/markets/douro'));
      assert.ok(publicUrls.includes(origin + '/vendors/' + card.vendor_id));
      const privatePage = await discover('/?thread=' + randomUUID());
      assert.equal(privatePage.headers.get('x-robots-tag'), 'noindex');
      assert.doesNotMatch(await privatePage.text(), /Douro Reserva|rel="canonical"/);
      const query = 'listings?market=' + market.id + '&category=' + category.id + '&q=Reserva';
      assert.deepEqual((await anon(query)).value.items.map(item => [item.id,item.category_template]),
        [[listing.id,'red']]);
      assert.deepEqual((await anon('listings?q=clarinet')).value.items, []);
      const own = (await stranger('my-listings')).value.items;
      assert.equal(own.length, 0);
      const update = {...details, ...listing, status: 'paused', market: market.id, category: category.id};
      await stranger('update-listing', update, 409);
      const paused = (await seller('update-listing', update)).value;
      await anon('listing?id=' + listing.id, undefined, 404);
      assert.equal((await discover(publicPath)).status, 404);
      const pausedUrls = await (await discover('/sitemap.xml')).text();
      assert.ok(!pausedUrls.includes(publicPath));
      assert.ok(!pausedUrls.includes('/vendors/' + card.vendor_id));
      assert.ok(!pausedUrls.includes('/markets/douro'));
      await seller('update-listing', {...update, status: 'active'}, 409);
      listing = (await seller('update-listing', {...update, ...paused, status: 'active'})).value;
    });

    await t.test('drafts, photos and retirement preserve privacy and listing versions',async()=>{
      const id=randomUUID();
      const draft=(await seller('create-draft',{id},201)).value;
      assert.equal((await seller('create-draft',{id},201)).value.id,id);
      await stranger('my-listing?id='+id,undefined,404);
      await anon('listing?id='+id,undefined,404);
      const saved=(await seller('save-draft',{...draft,title:'V',price:'',photos:[]})).value;
      const photoUrl='upload-listing-photo?listing='+id;
      const file=await sharp({create:{width:2048,height:1024,channels:3,background:'#c0ffee'}})
        .withMetadata().withExifMerge({IFD0:{Make:'Test camera'}}).jpeg().toBuffer();
      const headers={'content-type':'application/octet-stream'};
      await anon(photoUrl,file,401,headers);
      await stranger(photoUrl,file,404,headers);
      await seller(photoUrl,Buffer.alloc(3000001),413,headers);
      await seller(photoUrl,Buffer.from('not an image'),400,headers);
      const photo=(await seller(photoUrl,file,201,headers)).value;
      assert.deepEqual([photo.width,photo.height],[1600,800]);
      const image='listing-photo?id='+photo.id;
      await anon(image,undefined,404);
      const thumbnail=await seller(image+'&size=thumb');
      assert.equal((await sharp(thumbnail.value).metadata()).width,480);
      const small=await sharp({create:{width:240,height:320,channels:3,background:'#c0ffee'}})
        .withMetadata({orientation:6}).jpeg().toBuffer();
      const smallPhoto=(await seller(photoUrl,small,201,headers)).value;
      assert.deepEqual([smallPhoto.width,smallPhoto.height],[320,240]);
      const smallThumb=await seller('listing-photo?id='+smallPhoto.id+'&size=thumb');
      const smallMetadata=await sharp(smallThumb.value).metadata();
      assert.deepEqual([smallMetadata.format,smallMetadata.width,smallMetadata.height],['webp',320,240]);
      assert.equal(smallMetadata.exif,undefined);
      const issued=(await email('auth/email',{email:'buyer@example.org',locale:'pt-PT'})).value;
      await email('auth/verify-email',{...issued,code});
      await email('seller',{name:'Email seller'});
      const emailDraft=(await email('create-draft',{id:randomUUID()},201)).value;
      const emailPhoto=(await email('upload-listing-photo?listing='+emailDraft.id,small,201,headers)).value;
      await email('listing-photo?id='+emailPhoto.id);
      await seller('listing-photo?id='+emailPhoto.id,undefined,404);
      await email('auth/logout',{});
      const data={...details,id,version:saved.version,title:'Workshop vise',market:market.id,category:category.id,
        shipping:true,pickup_area:'Lisbon',photos:[{id:photo.id,alt:'Vise shown from the front'}],
        tags:[{label:'Restored',translations:{'zh-CN':'已修复',es:'Restaurado',it:'Restaurato',ru:'Восстановлено',ro:'Restaurat'}}]};
      assert.deepEqual(pinned,[]);
      await seller('publish-draft',{...data,tags:[{label:'Restored',translations:{xx:'Unknown locale'}}]},400);
      await seller('publish-draft',{...data,tags:[{label:'Restored'},{label:'restored'}]},400);
      const published=(await seller('publish-draft',data)).value;
      const publicTag=(await anon('listing?id='+id)).value.tags[0];
      assert.equal(listingTagLabel(publicTag,'zh-CN'),'已修复');
      assert.equal(listingTagLabel(publicTag,'it'),'Restaurato');
      assert.equal(listingTagLabel(publicTag,'ru'),'Восстановлено');
      assert.equal(listingTagLabel(publicTag,'ro'),'Restaurat');
      assert.equal(listingTagLabel(publicTag,'fr'),'Restored');
      assert.equal((await anon('listings?template=red&q=restaurado')).value.items[0].id,id);
      assert.deepEqual((await anon('listings?template=white&q=restaurado')).value.items,[]);
      assert.equal((await seller('my-listing?id='+id)).value.tags[0].label,'Restored');
      assert.equal((await anon('listing?id='+id)).value.shipping,true);
      assert.equal((await anon('listing?id='+id)).value.photos[0].id,photo.id);
      assert.equal((await anon('listing?id='+id)).value.photos[0].detail_cid,undefined);
      const names=[photo.id+'-thumb.webp',photo.id+'-detail.webp'];
      assert.deepEqual(pinned,[names]);
      pinUnavailable=false;
      const refreshed=(await seller('update-listing',{...data,version:published.version})).value;
      assert.deepEqual(pinned,[names,names]);
      const mirrored=(await anon('listing?id='+id)).value.photos[0];
      const cover=(await anon('listings?q=vise')).value.items[0].cover;
      assert.equal(ipfsPhotoUrl(mirrored,'detail'),'https://ipfs.nftfactory.org/ipfs/'+mockCid);
      assert.equal(ipfsPhotoUrl(cover,'thumb'),ipfsPhotoUrl(mirrored,'thumb'));
      await anon(image);
      assert.equal((await seller('my-listings?status=active&q=vise')).value.items[0].id,id);
      const archived=(await seller('listing-state',{...refreshed,action:'archive'})).value;
      assert.deepEqual(pinned,[names,names]);
      await anon(image,undefined,404);
      await seller('listing-state',{...published,action:'pause'},409);
      const restored=(await seller('listing-state',{...archived,action:'restore'})).value;
      assert.equal(restored.status,'paused');
      await seller('listing-state',{...restored,action:'sold'});
      await anon('listing?id='+id,undefined,404);
    });

    await t.test('approved placement and listing locations preserve drafts and reject bypasses',async()=>{
      const c=client('192.0.2.45');await signIn(c,wallet());await c('seller',{name:'Location tester'});
      const legacy=(await anon('market?slug=legacy')).value;
      assert.equal(legacy.approved,false);assert.equal(legacy.market_group,'other');
      const m=(await anon('markets?origin_country=PT')).value.items.find(m=>m.market_group==='alentejo');
      const cat=(await anon('categories?market='+m.id)).value.items.find(c=>c.template_key==='white');
      let item=(await c('listings',{...details,market:m.id,category:cat.id,country:'pt',city:'Lisboa'},201)).value;
      assert.equal((await anon('listing?id='+item.id)).value.city,'Lisboa');
      assert.deepEqual((await anon('listings?country=PT&city=LISBOA&group=alentejo&template=white')).value.items.map(row=>row.id),[item.id]);
      await c('update-market',{...m,city:'Porto'},403);
      item=(await c('update-listing',{...details,...item,market:m.id,category:cat.id,country:'US',city:'New York'})).value;
      assert.deepEqual((await anon('listings?country=PT&city=Lisboa')).value.items,[]);
      assert.deepEqual((await anon('listings?country=US&city=new%20york')).value.items.map(row=>row.id),[item.id]);
      await anon('markets?country=ZZ',undefined,400);await anon('listings?city=Lisboa',undefined,400);
      await anon('markets?group=other',undefined,400);
      const draft=(await c('create-draft',{id:randomUUID()},201)).value;
      await c('save-draft',{...draft,market:legacy.id},400);
      const saved=(await c('save-draft',{...draft,country:'JP',city:'京都市'})).value;
      assert.equal((await c('my-listing?id='+draft.id)).value.city,'京都市');
      const published=(await c('publish-draft',{...details,...saved,market:m.id,category:cat.id,country:'JP',city:'京都市'})).value;
      assert.equal((await anon('listing?id='+draft.id)).value.city,'京都市');
      await c('listing-state',{...published,action:'archive'});await c('listing-state',{...item,action:'archive'});
    });

    await t.test('global origin, local fulfillment and listing currency are independent', async () => {
      const globalSeller=client('192.0.2.49');
      await signIn(globalSeller,wallet());
      await globalSeller('seller',{name:'Global fixture seller'});
      const marlborough=(await anon('market?slug=nz-marlborough')).value;
      const type=(await anon('categories?market='+marlborough.id)).value.items.find(item=>item.template_key==='white');
      const input={...details,title:'Marlborough test wine',market:marlborough.id,category:type.id,
        country:'GB',city:'London',price:'25.50',currency:'NZD'};
      const listed=(await globalSeller('listings',input,201)).value;
      const card=(await anon('listing?id='+listed.id)).value;
      assert.equal(card.origin_country,'NZ');
      assert.equal(card.country,'GB');
      assert.equal(card.currency,'NZD');
      const matching=(await anon('listings?origin_country=NZ&country=GB&region=nz-marlborough&currency=NZD')).value;
      assert.deepEqual(matching.items.map(item=>item.id),[listed.id]);
      assert.deepEqual((await anon('listings?origin_country=GB&country=GB&currency=NZD')).value.items,[]);
      await anon('listings?origin_country=XX',undefined,400);
      await anon('listings?currency=AAA',undefined,400);
      await globalSeller('listings',{...input,wine:{...input.wine,origin_country:'FR'}},400);
      const nzPage=await discover('/countries/nz');
      assert.equal(nzPage.status,200);
      assert.match(await nzPage.text(),/Wines from New Zealand/);
      const formerInternational=(await anon('market?slug=international')).value;
      const formerType=(await anon('categories?market='+formerInternational.id)).value.items.find(item=>item.template_key==='white');
      const legacyInput={...input,market:formerInternational.id,category:formerType.id,wine:{...input.wine,origin:'Hua Hin, Thailand'}};
      const legacy=(await globalSeller('listings',legacyInput,201)).value;
      assert.equal((await anon('listing?id='+legacy.id)).value.wine.origin,'Hua Hin, Thailand');
      assert.equal((await anon('listing?id='+legacy.id)).value.origin_country,null);
      const moved=(await globalSeller('update-listing',{...legacyInput,...legacy,
        wine:{...legacyInput.wine,origin_country:'th',origin:'Hua Hin'}})).value;
      assert.deepEqual((await anon('listings?origin_country=TH')).value.items.map(item=>item.id),[legacy.id]);
      assert((await anon('wine-regions')).value.countries.includes('TH'));
      assert.equal((await discover('/countries/th')).status,200);
      await globalSeller('listing-state',{...moved,action:'archive'});
      await globalSeller('listing-state',{...listed,action:'archive'});
    });

    await t.test('wine filters match declared blends, selected grapes and older alias entries', async () => {
      const grower=client('192.0.2.57');
      await signIn(grower,wallet());
      await grower('seller',{name:'Variety fixture seller'});
      const input={...details,title:'Variety fixture GSM',market:market.id,category:category.id,
        wine:{producer:'Fixture Cellar',vintage:'2020',varieties:['grenache','syrah','mourvedre'],blend:'gsm'}};
      const draft=(await grower('create-draft',{id:randomUUID()},201)).value;
      const saved=(await grower('save-draft',{...input,...draft})).value;
      assert.deepEqual((await grower('my-listing?id='+saved.id)).value.wine,input.wine);
      const blend=(await grower('publish-draft',{...input,...saved})).value;
      assert.deepEqual((await anon('listing?id='+blend.id)).value.wine,input.wine);
      const legacy=(await grower('listings',{...input,title:'Variety fixture legacy red',wine:{
        producer:'Fixture Cellar',vintage:'2020',grapes:'Garnacha (40%), 60,0% SHIRAZ'}},201)).value;
      const whiteType=(await anon('categories?market='+market.id)).value.items.find(type=>type.template_key==='white');
      const white=(await grower('listings',{...input,title:'Variety fixture legacy white',category:whiteType.id,wine:{
        producer:'Fixture Cellar',vintage:'2020',grapes:'Grenache Blanc, SÉMILLON'}},201)).value;
      const find=async filters=>(await anon('listings?q=Variety+fixture&'+filters)).value.items.map(item=>item.id).sort();
      assert.deepEqual(await find('variety=grenache'),[blend.id,legacy.id].sort());
      assert.deepEqual(await find('variety=grenache-blanc'),[white.id]);
      assert.deepEqual(await find('variety=semillon'),[white.id]);
      assert.deepEqual(await find('grape=Shiraz'),[blend.id,legacy.id].sort());
      assert.deepEqual(await find('variety=syrah&blend=gsm'),[blend.id]);
      assert.deepEqual(await find('blend=any'),[blend.id]);
      assert.deepEqual(await find('variety=chardonnay&blend=gsm'),[]);
      await anon('listings?blend=invalid',undefined,400);
      await anon('listings?variety=invalid',undefined,400);
      await grower('listings',{...input,wine:{...input.wine,varieties:['invalid']}},400);
      await grower('listings',{...input,wine:{...input.wine,blend:'any'}},400);
      for (const item of [blend,legacy,white]) await grower('listing-state',{...item,action:'archive'});
    });

    await t.test('only the seller can delete an unpublished draft and its private photos', async () => {
      const draftSeller=client('192.0.2.11');
      await signIn(draftSeller,wallet());
      await draftSeller('seller',{name:'Draft test seller'});
      const draft=(await draftSeller('create-draft',{id:randomUUID()},201)).value;
      const file=await sharp({create:{width:12,height:12,channels:3,background:'#888'}}).png().toBuffer();
      const headers={'content-type':'application/octet-stream'};
      const photo=(await draftSeller('upload-listing-photo?listing='+draft.id,file,201,headers)).value;
      const saved=(await draftSeller('save-draft',{...draft,title:'Disposable draft',photos:[{id:photo.id,alt:''}]})).value;
      await anon('delete-draft',saved,401);
      await stranger('delete-draft',saved,409);
      await draftSeller('delete-draft',draft,409);
      await seller('delete-draft',listing,409);
      await draftSeller('listing-photo?id='+photo.id);
      const archived=(await draftSeller('listing-state',{...saved,action:'archive'})).value;
      const results=await Promise.allSettled([draftSeller('delete-draft',archived),draftSeller('delete-draft',archived)]);
      assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
      assert.match(results.find(result=>result.status==='rejected').reason.message,/409/);
      await draftSeller('my-listing?id='+draft.id,undefined,404);
      await draftSeller('listing-photo?id='+photo.id,undefined,404);
      assert.equal((await sql`SELECT count(*)::int AS count FROM adega.listing_images WHERE listing_id=${draft.id}`)[0].count,0);
      await assert.rejects(sql`DELETE FROM adega.listings WHERE id=${listing.id}`,{code:'42501'});
      const blank=(await draftSeller('create-draft',{id:randomUUID()},201)).value;
      await draftSeller('delete-draft',blank);
      await draftSeller('my-listing?id='+blank.id,undefined,404);
    });

    await t.test('external contact is opt-in, listing-scoped, and revocable', async () => {
      const route = 'listing-contact?id=' + listing.id;
      const shared = {
        email: 'sales+shop@example.org', whatsapp: '+12025550123', telegram: 'tools_shop',
        wechat: 'tools_shop', sms: '+12025550124', signal:'https://signal.me/#eu/Example_token-used-only_in_tests', facebook:'https://www.facebook.com/profile.php?id=12345',
        instagram:'https://www.instagram.com/tools.shop',twitter:'https://x.com/tools_shop'
      };
      await anon(route, undefined, 401);
      await buyer('seller-contact', undefined, 403);
      const initial = {options: {}, version: 0};
      assert.deepEqual((await seller('seller-contact')).value, initial);
      assert.deepEqual((await buyer(route)).value, {options: {}});
      await seller('seller-contact', {version: 0, options: {email: 'bad@example.org?bcc=other@example.org'}}, 400);
      await seller('seller-contact', {version: 0, options: {whatsapp: 'https://wa.me.invalid/12025550123'}}, 400);
      await seller('seller-contact', {version: 0, options: {telegram: 'https://t.me/tools_shop?text=hello'}}, 400);
      await seller('seller-contact', {version: 0, options: {wechat: 'not an id'}}, 400);
      await seller('seller-contact', {version: 0, options: {sms: '+12025550124?body=hello'}}, 400);
      for (const signal of [shared.signal.replace('signal.me','signal.me.example.org'),
        shared.signal.replace('signal.me','signal.me@example.org'),
        shared.signal.replace('#eu/','#p/'), 'javascript:alert(1)']) {
        await seller('seller-contact', {version: 0, options: {signal}}, 400);
      }
      await seller('seller-contact', {version: 0, options: {facebook: 'https://facebook.com.evil.example/shop'}}, 400);
      await seller('seller-contact', {version: 0, options: {instagram: 'https://instagram.com/p/Example'}}, 400);
      await seller('seller-contact', {version: 0, options: {twitter: 'https://x.com/intent'}}, 400);
      const options = {...shared, whatsapp: 'https://wa.me/12025550123', telegram: 'https://t.me/tools_shop',
        sms: '+1 (202) 555-0124',facebook:'https://m.facebook.com/people/Tools-Shop/12345/',
        instagram:'@Tools.Shop',twitter:'https://twitter.com/Tools_Shop?s=21'};
      assert.deepEqual((await seller('seller-contact', {version: 0, options})).value, {options: shared, version: 1});
      const {email: contactAddress, ...optionalLinks} = shared;
      assert.deepEqual((await buyer(route)).value, {options: optionalLinks});
      assert.equal((await seller('seller-contact')).value.options.email, contactAddress);
      await seller('contact-email/send',{purpose:'seller',email:'unsaved@example.org'},409);
      const contactProof = {purpose:'seller',...(await seller('contact-email/send',{purpose:'seller',email:shared.email})).value,code};
      await stranger('contact-email/verify',contactProof,401);
      await seller('contact-email/verify',{...contactProof,purpose:'forwarding'},401);
      await seller('contact-email/verify',contactProof);
      await seller('contact-email/verify',contactProof,401);
      assert.deepEqual((await buyer(route)).value,{options:shared,emailVerified:true});
      await buyer('seller-verification',{channel:'sms',action:'start'},403);
      await seller('seller-verification',{channel:'sms',action:'start'});
      await seller('seller-verification',{channel:'whatsapp',action:'start'});
      const wrong = phoneProofs.sms===phoneProofs.whatsapp ? (phoneProofs.sms==='00000000'?'11111111':'00000000') : phoneProofs.sms;
      await seller('seller-verification',{channel:'whatsapp',action:'verify',code:wrong},401);
      await seller('seller-verification',{channel:'sms',action:'verify',code:phoneProofs.sms});
      await seller('seller-verification',{channel:'sms',action:'verify',code:phoneProofs.sms},401);
      await seller('seller-verification',{channel:'whatsapp',action:'verify',code:phoneProofs.whatsapp});
      const telegram = (await seller('seller-verification',{channel:'telegram',action:'start'})).value;
      const challenge = new URL(telegram.url).searchParams.get('start');
      const webhook = 'seller-verification/telegram';
      const update = username=>({message:{chat:{id:321,type:'private'},from:{id:321,is_bot:false,username},
        text:'/start '+challenge}});
      await anon(webhook,update(shared.telegram),403);
      const headers = {origin:'https://telegram.org','x-telegram-bot-api-secret-token':telegramSecret};
      await anon(webhook,update('wrong_handle'),200,headers);
      assert.equal((await seller('seller-verification')).value.statuses.telegram,'pending');
      await anon(webhook,update(shared.telegram),200,headers);
      assert.equal((await seller('seller-verification')).value.statuses.telegram,'verified');
      const legacyCode = '12345678';
      const legacyRequest = randomUUID();
      await sql`INSERT INTO adega.seller_channel_verification
        (account_id,channel,id,target,session_hash,proof_hash,expires_at,verified_at)
        SELECT a.id,'facebook',${legacyRequest}::uuid,${shared.facebook},s.hash,
          encode(sha256(convert_to(${legacyRequest+':'+legacyCode},'UTF8')),'hex'),now()+interval '30 minutes',NULL
        FROM adega.listings l JOIN adega.accounts a ON a.id=l.seller_id
        JOIN LATERAL (SELECT hash FROM adega.sessions WHERE account_id=a.id AND expires_at>now() LIMIT 1) s ON true
        WHERE l.id=${listing.id}
        UNION ALL
        SELECT a.id,'wechat',${randomUUID()}::uuid,${shared.wechat},'historical',NULL,now(),now()
        FROM adega.listings l JOIN adega.accounts a ON a.id=l.seller_id WHERE l.id=${listing.id}`;
      const retired = ['wechat','facebook','instagram','twitter'];
      for (const channel of retired) {
        await seller('seller-verification',{channel,action:'start'},400);
        await seller('seller-verification',{channel,action:'verify',code:legacyCode},400);
      }
      const verification = (await seller('seller-verification')).value;
      assert.deepEqual(verification.statuses,{sms:'verified',whatsapp:'verified',telegram:'verified',wechat:'verified'});
      assert.ok(retired.every(channel=>!verification.available[channel]));
      authority='superadmin';
      for (const queue of ['seller-verification/wechat-queue','seller-verification/manual-queue']) {
        await stranger(queue,undefined,404);
        await stranger(queue,{id:legacyRequest},404);
      }
      authority='absent';
      assert.deepEqual((await buyer(route)).value,{options:shared,emailVerified:true,
        verifiedChannels:['sms','telegram','wechat','whatsapp']});
      assert.equal((await anon('listing?id=' + listing.id)).value.contact_options, undefined);
      assert.deepEqual((await stranger('seller-contact?id=' + listing.id)).value, initial);
      await seller('seller-contact', {version: 1, options: {wechat: shared.wechat}});
      await seller('seller-contact', {version: 1, options}, 409);
      assert.deepEqual((await buyer(route)).value, {options: {wechat: shared.wechat},verifiedChannels:['wechat']});
      await seller('seller-contact', {version: 2, options: {}});
      assert.deepEqual((await buyer(route)).value, {options: {}});
      await seller('seller-contact', {version: 3, options: {wechat:shared.wechat}});
      assert.deepEqual((await buyer(route)).value, {options: {wechat:shared.wechat}});
      await seller('seller-contact', {version: 4, options: {}});
    });

    await t.test('self-serve social proofs bind the provider account to the saved profile and session',async()=>{
      const profiles={twitter:'@shop_x',instagram:'@shop.inst',facebook:'https://www.facebook.com/profile.php?id=12345'};
      const saved=(await seller('seller-contact',{version:5,options:profiles})).value;
      const start='social-verification/start';
      await anon(start,{channel:'twitter'},401);
      await buyer(start,{channel:'twitter'},403);
      await seller(start,{channel:'twitter'},403,{origin:'https://example.org'});
      async function begin(channel) {
        const {value} = await seller(start,{channel});
        const authorize = new URL(value.url);
        const callback = new URL(authorize.searchParams.get('redirect_uri'));
        assert.equal(callback.origin,origin);
        assert.equal(callback.pathname,'/api/social-verification/'+channel+'/callback');
        if (channel==='twitter') {
          assert.equal(authorize.origin,'https://x.com');
          assert.equal(authorize.searchParams.get('code_challenge_method'),'S256');
          xCodeChallenge=authorize.searchParams.get('code_challenge');
        }
        callback.searchParams.set('state',authorize.searchParams.get('state'));
        callback.searchParams.set('code','synthetic');
        return callback.pathname.slice(5)+callback.search;
      }
      async function complete(callback,status,client=seller) {
        const {response}=await client(callback,undefined,303);
        assert.equal(response.headers.get('location'),origin+'/?seller=profile'+(status?'&contactStatus='+status:''));
        assert.equal(response.headers.get('set-cookie'),null);
      }
      const first=await begin('twitter');
      await complete(first,'expired',stranger);
      assert.equal(tokenRequests,0);
      await complete(first,'mismatch');
      await complete(first,'expired');
      assert.equal(tokenRequests,1);
      xUsername='shop_x';
      await complete(await begin('twitter'),'');
      await complete(await begin('instagram'),'');
      await complete(await begin('facebook'),'mismatch');
      facebookTasks=['MANAGE'];
      await complete(await begin('facebook'),'');
      const card='listing-contact?id='+listing.id;
      assert.deepEqual((await buyer(card)).value.verifiedChannels,['facebook','instagram','twitter']);
      const beforeChange=await begin('instagram');
      await seller('seller-contact',{version:saved.version,options:{...profiles,instagram:'@new.shop'}});
      await complete(beforeChange,'mismatch');
      assert.deepEqual((await buyer(card)).value.verifiedChannels,['facebook','twitter']);
      await seller('seller-contact',{version:saved.version+1,options:{}});
    });

    await t.test('contacts stay private, support concurrent safe retries, and respect visibility', async () => {
      const data = {listing: listing.id, message: 'Can I pick it up on Saturday?', messageId: randomUUID()};
      await seller('contact', data, 404);
      const [first, second] = await Promise.all([buyer('contact', data, 201), buyer('contact', data, 201)]);
      const thread = first.value.thread_id;
      assert.equal(second.value.thread_id, thread);
      await anon('thread?id=' + thread, undefined, 401);
      await stranger('thread?id=' + thread, undefined, 404);
      await stranger('reply', {thread, message: 'Can I read this?', messageId: randomUUID()}, 404);
      assert.equal((await stranger('inbox')).value.items.length, 0);
      assert.equal((await seller('inbox')).value.items[0].id, thread);
      const received = (await seller('thread?id=' + thread)).value.items;
      assert.equal(received.length, 1);
      assert.equal(received[0].body, data.message);
      assert.equal(received[0].mine, false);
      await seller('reply', {thread, message: 'Saturday works.', messageId: randomUUID()}, 201);
      const messages = (await buyer('thread?id=' + thread)).value.items;
      assert.deepEqual(messages.map(m => m.mine), [false, true]);
      for (const mode of ['absent','mercado','expired']) {
        authority = mode;
        await stranger('moderate', {id: listing.id, hidden: true, reason: 'Review requested'}, 403);
      }
      authority = 'valid';
      assert.equal((await stranger('roles/access')).value.admin, false);
      assert.equal((await stranger('roles/access')).value.moderation, true);
      await stranger('moderate', {id: listing.id, hidden: true, reason: 'Review requested'});
      await anon('listing?id=' + listing.id, undefined, 404);
      assert.equal((await discover('/listings/' + listing.id)).status, 404);
      assert.ok(!(await (await discover('/sitemap.xml')).text()).includes(listing.id));
      assert.deepEqual((await anon('cart-items?ids=' + listing.id)).value.items, []);
      await buyer('listing-contact?id=' + listing.id, undefined, 404);
      await email('contact', data, 401);
      await buyer('contact', {...data, messageId: randomUUID()}, 404);
      await seller('thread?id=' + thread);
      await stranger('moderate', {id: listing.id, hidden: false, reason: 'Review complete'});
      await anon('listing?id=' + listing.id);
      assert.equal((await sql`SELECT count(*)::int AS n FROM adega.moderation_audit`)[0].n, 2);
      authority = 'superadmin';
      assert.equal((await stranger('roles/access')).value.superadmin, true);
      const change = {action:'revoke',wallet:buyerWallet.address};
      assert.equal((await stranger('roles/change', {role:'admin',...change})).value.transaction.from,
        strangerWallet.address.toLowerCase());
      assert.equal((await stranger('roles/change', {role:'superadmin',...change})).value.controllerCall.value, '0');
      authority = 'absent';
      assert.equal((await stranger('roles/access')).value.moderation, false);
      await stranger('roles/change', {role:'admin',...change}, 403);
    });

    await t.test('archiving and deleting only change the participant’s own inbox', async () => {
      const shopper = client('192.0.2.99');
      await signIn(shopper, wallet());
      const original = 'Is this item available for pickup?';
      const {value:{thread_id:thread}} = await shopper('contact', {listing:listing.id,message:original,messageId:randomUUID()}, 201);
      const action = {thread,action:'archive'};
      const route = 'thread?id=' + thread;
      const find = async (client,folder='inbox') =>
        (await client('inbox?folder=' + folder)).value.items.find(item => item.id===thread);
      await anon('chat-folder', action, 401);
      await stranger('chat-folder', action, 404);
      assert.ok(await find(shopper));
      await shopper('chat-folder', action);
      assert.equal(await find(shopper), undefined);
      assert.ok(await find(shopper,'archived'));
      assert.ok(await find(seller));
      assert.equal((await shopper(route)).value.archived, true);
      assert.equal((await seller(route)).value.archived, false);
      await shopper('chat-folder', {thread,action:'restore'});
      assert.ok(await find(shopper));
      assert.equal(await find(shopper,'archived'), undefined);
      const {value:before} = await shopper(route);
      const deletion = {thread,action:'delete',through:before.latest_sequence};
      await shopper('chat-folder', deletion);
      assert.equal(await find(shopper), undefined);
      assert.equal(await find(shopper,'archived'), undefined);
      await shopper(route, undefined, 404);
      await shopper('reply', {thread,message:'Hidden chat reply',messageId:randomUUID()}, 404);
      assert.deepEqual((await seller(route)).value.items.map(item => item.body), [original]);
      const newReply = 'Yes, I can meet this weekend.';
      await seller('reply', {thread,message:newReply,messageId:randomUUID()}, 201);
      await shopper('chat-folder', deletion);
      assert.ok(await find(shopper));
      assert.deepEqual((await shopper(route)).value.items.map(item => item.body), [newReply]);
      await shopper('chat-folder', action);
      await shopper('chat-folder', deletion);
      assert.ok(await find(shopper,'archived'));
      await shopper('chat-folder', {thread,action:'restore'});
      await shopper('reply', {thread,message:'Thanks, that works.',messageId:randomUUID()}, 201);
      assert.equal((await seller(route)).value.items.length, 3);
    });

    await t.test('MCP grants bind listing and chat tools to the authorizing account', async () => {
      const settings = 'settings/agent-access';
      const requestGrant = (label,scopes) => ({action:'create',label,scopes});
      const all = ['listings.manage','chat.read','chat.send'];
      const sellerClient = client('192.0.2.95'), buyerClient = client('192.0.2.96');
      await signIn(sellerClient,wallet());
      await signIn(buyerClient,wallet());
      await sellerClient('seller',{name:'MCP test seller'});
      await anon(settings,requestGrant('Anonymous client',all),401);
      await buyerClient(settings,requestGrant('Invalid scope',['admin']),400);
      await buyerClient(settings,requestGrant('Seller scope',['listings.manage']),403);
      await buyerClient(settings,requestGrant('Foreign origin',['chat.read']),403,{origin:'https://example.org'});
      for (const duration of [null,'forever']) {
        await buyerClient(settings,{...requestGrant('Invalid duration',['chat.read']),duration},400);
      }
      const sellerGrant = (await sellerClient(settings,requestGrant('Synthetic seller',all),201)).value;
      const buyerGrant = (await buyerClient(settings,{...requestGrant('Synthetic buyer',['chat.read','chat.send']),duration:'until-revoked'},201)).value;
      const readGrant = (await buyerClient(settings,{...requestGrant('Read only',['chat.read']),duration:'seven-days'},201)).value;
      const unrelated = (await stranger(settings,requestGrant('Another account',['chat.read','chat.send']),201)).value;
      assert.deepEqual((await sellerClient(settings)).value.grants,[sellerGrant.grant]);
      for (const timed of [sellerGrant,readGrant]) {
        const days = (new Date(timed.grant.expires_at).getTime()-Date.now())/86400000;
        assert.ok(days>6 && days<8);
      }
      assert.equal(buyerGrant.grant.expires_at,null);
      const {grants} = (await buyerClient(settings)).value;
      assert.deepEqual(grants.find(grant=>grant.id===buyerGrant.grant.id),buyerGrant.grant);
      assert.equal((await sql`SELECT isfinite(expires_at) AS finite FROM adega.agent_grants WHERE id=${buyerGrant.grant.id}`)[0].finite,false);
      assert.equal((await sql`SELECT credential_hash FROM adega.agent_grants WHERE id=${sellerGrant.grant.id}`)[0].credential_hash.length,64);
      await buyerClient(settings,{action:'revoke',id:sellerGrant.grant.id},404);
      await sellerClient(settings,{action:'revoke',id:buyerGrant.grant.id},404);

      async function rpc(token,method,params,expected=200,extraHeaders={}) {
        const headers = {'Content-Type':'application/json',...extraHeaders};
        if (token) headers.Authorization = 'Bearer ' + token;
        const response = await app(new Request(origin+'/api/mcp',{method:'POST',headers,
          body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}));
        const data = await response.json();
        assert.equal(response.status,expected,JSON.stringify(data));
        assert.match(response.headers.get('cache-control'),/no-store/);
        return data;
      }
      const call = (grant,name,args) => rpc(grant.token,'tools/call',{name:'adega.'+name,arguments:args});
      const success = async (grant,name,args) => {
        const {result,error} = await call(grant,name,args);
        assert.ok(result && !result.isError,JSON.stringify(result ?? error));
        return result.structuredContent;
      };
      const denied = async (grant,name,args) => assert.equal((await call(grant,name,args)).result?.isError,true);
      await rpc(null,'tools/list',{},401);
      await rpc(sellerGrant.token,'tools/list',{},403,{origin:'https://example.org'});
      await rpc(sellerGrant.token,'tools/list',{},403,{cookie:'irrelevant=1'});
      assert.equal((await rpc(sellerGrant.token,'initialize',{protocolVersion:'2025-11-25'})).result.protocolVersion,'2025-11-25');
      assert.ok((await rpc(sellerGrant.token,'tools/list',{})).result.tools.some(tool=>tool.name==='adega.publish_draft'));
      const draftId = randomUUID();
      await denied(buyerGrant,'create_draft',{id:draftId});
      const draft = await success(sellerGrant,'create_draft',{id:draftId});
      assert.equal((await success(sellerGrant,'create_draft',{id:draftId})).id,draftId);
      const create = {...details,id:draftId,version:draft.version,title:'Synthetic MCP listing',market:market.id,category:category.id,
        wine:{producer:'Fixture Cellar',vintage:'2019',varieties:['touriga-nacional','touriga-franca'],blend:'douro-red'}};
      assert.equal((await call(sellerGrant,'publish_draft',{...create,seller_id:randomUUID()})).error.code,-32602);
      const published = await success(sellerGrant,'publish_draft',create);
      const listing = await success(buyerGrant,'get_listing',{id:draftId});
      assert.equal(listing.title,'Synthetic MCP listing');
      assert.deepEqual(listing.wine,create.wine);
      const matches = await success(buyerGrant,'search_listings',{variety:'touriga-franca',blend:'douro-red'});
      assert(matches.items.some(item=>item.id===draftId));
      const message = {listing:draftId,message:'Do you deliver?',messageId:randomUUID()};
      await denied(readGrant,'contact_seller',message);
      const received = await success(buyerGrant,'contact_seller',message);
      const {thread_id:thread} = received;
      assert.deepEqual(await success(buyerGrant,'contact_seller',message),received);
      assert.equal((await success(sellerGrant,'list_conversations',{})).items.some(row=>row.id===thread),true);
      await denied(unrelated,'read_conversation',{id:thread});
      await denied(unrelated,'reply',{thread,message:'Foreign reply',messageId:randomUUID()});
      await success(sellerGrant,'reply',{thread,message:'Yes, I can deliver.',messageId:randomUUID()});
      assert.deepEqual((await success(readGrant,'read_conversation',{id:thread})).items.map(row=>row.body),
        ['Yes, I can deliver.','Do you deliver?']);
      const strangerSeller = client('192.0.2.98');
      await signIn(strangerSeller,wallet());
      await strangerSeller('seller',{name:'Second MCP seller'});
      const otherListings = (await strangerSeller(settings,requestGrant('Other seller',['listings.manage']),201)).value;
      await denied(otherListings,'get_my_listing',{id:draftId});
      await denied(otherListings,'update_listing',{...create,version:published.version});
      const current = await success(sellerGrant,'update_listing',{...create,version:published.version,title:'Updated MCP listing'});
      await success(sellerGrant,'change_listing_state',{id:draftId,version:current.version,action:'archive'});
      await denied(buyerGrant,'get_listing',{id:draftId});
      await buyerClient(settings,{action:'revoke',id:buyerGrant.grant.id});
      await rpc(buyerGrant.token,'tools/list',{},401);
      dbTool('psql',[...db,'-c',`UPDATE adega.agent_grants SET expires_at=now()-interval '1 second' WHERE id='${readGrant.grant.id}'`]);
      await rpc(readGrant.token,'tools/list',{},401);
      await denied(otherListings,'list_conversations',{});
    });

    await t.test('signed-in flags hide listings until an authorized moderator reviews them', async () => {
      const id = randomUUID();
      const draft = (await stranger('create-draft',{id},201)).value;
      const file = await sharp({create:{width:64,height:64,channels:3,background:'#c0ffee'}}).jpeg().toBuffer();
      const photo = (await stranger('upload-listing-photo?listing='+id,file,201,{'content-type':'application/octet-stream'})).value;
      const data = {...details,id,version:draft.version,market:market.id,category:category.id,photos:[{id:photo.id}]};
      await stranger('publish-draft',data);
      const image = 'listing-photo?id='+photo.id;
      const flag = {id,reason:'Photo needs review'};
      assert.equal((await buyer('session')).value.listingFlags,true);
      await anon('flag-listing',flag,401);
      await buyer('flag-listing',flag,403,{origin:'https://example.org'});
      await buyer('flag-listing',flag,201);
      await seller('flag-listing',flag,409);
      await anon('listing?id='+id,undefined,404);
      await anon(image,undefined,404);
      await stranger(image);
      assert.equal((await discover('/listings/'+id)).status,404);
      assert.ok(!(await (await discover('/sitemap.xml')).text()).includes(id));
      assert.deepEqual((await anon('cart-items?ids='+id)).value.items,[]);
      assert.equal((await stranger('my-listings')).value.items.find(item=>item.id===id).under_review,true);
      const locked = (await stranger('my-listing?id='+id)).value;
      await stranger('update-listing',{...data,version:locked.version},409);
      await buyer('listing-reports',undefined,403);
      authority = 'valid';
      const report = (await stranger('listing-reports')).value.items[0];
      assert.equal(report.reason,flag.reason);
      assert.equal(report.title,details.title);
      assert.equal(report.reporter_id,undefined);
      const reviewPhoto = 'review-listing-photo?id='+photo.id+'&report='+report.id;
      await stranger(reviewPhoto);
      await stranger('review-listing-photo?id='+photo.id+'&report='+randomUUID(),undefined,404);
      await stranger('moderate',{id,hidden:false,reason:'Try direct restore'},409);
      const review = {id:report.id,version:report.version,hidden:false,reason:'Photo cleared'};
      await stranger('review-listing-report',{...review,version:review.version-1},409);
      for (const mode of ['absent','mercado','expired']) {
        authority = mode;
        await stranger('review-listing-report',review,403);
        await stranger(reviewPhoto,undefined,403);
      }
      authority = 'valid';
      await stranger('review-listing-report',review);
      await stranger('review-listing-report',review,409);
      await stranger(reviewPhoto,undefined,404);
      await anon('listing?id='+id);
      await anon(image);
      await buyer('flag-listing',flag,409);
      await shared('flag-listing',flag,201);
      const second = (await stranger('listing-reports')).value.items[0];
      await stranger('review-listing-report',{...review,id:second.id,version:second.version,hidden:true});
      await anon('listing?id='+id,undefined,404);
      assert.deepEqual((await stranger('listing-reports')).value.items,[]);
      assert.deepEqual(await sql`SELECT hidden FROM adega.moderation_audit WHERE listing_id=${id} ORDER BY id`,
        [{hidden:false},{hidden:true}]);
      authority = 'absent';
    });

    await t.test('vendor pages and ratings preserve visibility and private identities', async () => {
      const original = (await anon('listing?id='+listing.id)).value;
      const vendor = original.vendor_id;
      assert.ok(vendor);
      const legacy = (await sql`SELECT vendor_id FROM adega.accounts WHERE seller_name='Legacy vendor'`)[0];
      assert.equal((await anon('vendor?id='+legacy.vendor_id)).value.name,'Legacy vendor');
      const profile = (await seller('seller',{name:'Fixture Wine Shop',bio:'Independent tools <shop>'})).value;
      assert.equal(profile.vendor_id,vendor);
      const {value} = await anon('vendor?id='+vendor);
      assert.deepEqual(value,{id:vendor,name:'Fixture Wine Shop',bio:'Independent tools <shop>',website:null,photo_id:null,rating:{average:null,count:0}});
      assert.ok((await anon('listings?vendor='+vendor)).value.items.some(item=>item.id===listing.id));
      const publicPage = await discover('/vendors/'+vendor);
      assert.equal(publicPage.status,200);
      assert.match(await publicPage.text(),/Independent tools &lt;shop&gt;/);
      const rateListing = {type:'listing',id:listing.id,score:4};
      const rateVendor = {type:'vendor',id:vendor,score:5};
      await anon('rating',rateListing,401);
      await seller('rating',rateListing,403);
      await seller('rating',rateVendor,403);
      await buyer('rating',{...rateListing,score:6},400);
      await buyer('rating',rateVendor,403,{origin:'https://example.org'});
      await buyer('rating',rateListing);
      await buyer('rating',rateVendor);
      await buyer('rating',{...rateListing,score:2});
      await stranger('rating',{...rateListing,score:5});
      assert.deepEqual((await buyer('rating?type=listing&id='+listing.id)).value,{canRate:true,score:2});
      assert.deepEqual((await anon('listing?id='+listing.id)).value.rating,{average:3.5,count:2});
      assert.deepEqual((await anon('vendor?id='+vendor)).value.rating,{average:5,count:1});
      authority='valid';
      await stranger('moderate',{id:listing.id,hidden:true,reason:'Test hidden rating'});
      await buyer('rating',rateListing,404);
      assert.ok(!(await anon('listings?vendor='+vendor)).value.items.some(item=>item.id===listing.id));
      await stranger('moderate',{id:listing.id,hidden:false,reason:'Restore test listing'});
      authority='absent';
    });

    await t.test('seller website and resized public photo are optional, scoped, and removable', async () => {
      const vendor = (await seller('session')).value.account.vendor_id;
      const website = 'https://example.org/workshop?ref=adega&section=shop';
      for (const invalid of ['javascript:alert(1)', 'https://user:password@example.org', 'https://example.org/\npath']) {
        await seller('seller', {name:'Fixture Wine Shop', website:invalid}, 400);
      }
      await seller('seller', {name:'Fixture Wine Shop', website});
      await seller('seller', {name:'Fixture Wine Shop'});
      assert.equal((await anon('vendor?id=' + vendor)).value.website, website);
      const original = await sharp({create:{width:800,height:600,channels:3,background:'#222'}})
        .jpeg().withMetadata({orientation:6}).toBuffer();
      const binary = {'content-type':'application/octet-stream'};
      await anon('vendor-photo', original, 401, binary);
      await buyer('vendor-photo', original, 403, binary);
      await seller('vendor-photo', original, 403, {...binary,origin:'https://example.org'});
      await seller('vendor-photo', Buffer.from('invalid photo'), 400, binary);
      const photo = (await seller('vendor-photo', original, 200, binary)).value.photo_id;
      assert.equal((await seller('session')).value.account.vendor_photo_id, photo);
      const profile = (await anon('vendor?id=' + vendor)).value;
      assert.equal(profile.photo_id, photo);
      assert.equal(profile.email, undefined);
      assert.equal(profile.vendor_photo_webp, undefined);
      const publicPhoto = await anon('vendor-photo?id=' + photo);
      const info = await sharp(publicPhoto.value).metadata();
      assert.deepEqual([info.format,info.width,info.height,info.exif], ['webp',240,320,undefined]);
      assert.equal(publicPhoto.response.headers.get('x-content-type-options'), 'nosniff');
      const markup = await (await discover('/vendors/' + vendor)).text();
      assert.ok(markup.includes('/api/vendor-photo?id=' + photo));
      assert.ok(markup.includes(website.replace('&', '&amp;')));
      const replacement = (await seller('vendor-photo', original, 200, binary)).value.photo_id;
      assert.notEqual(replacement, photo);
      await anon('vendor-photo?id=' + photo, undefined, 404);
      await stranger('remove-vendor-photo?id=' + replacement, {});
      await anon('vendor-photo?id=' + replacement);
      await seller('remove-vendor-photo', {});
      await anon('vendor-photo?id=' + replacement, undefined, 404);
      await seller('seller', {name:'Fixture Wine Shop', website:''});
      const cleared = (await anon('vendor?id=' + vendor)).value;
      assert.equal(cleared.website, null);
      assert.equal(cleared.photo_id, null);
    });

    await t.test('public reports preserve visibility and only live Adega authority may review or hide', async () => {
      const reporter = client('192.0.2.90');
      const submit = 'public-report';
      const queue = 'public-reports';
      const review = 'review-public-report';
      const vendor = (await anon('listing?id=' + listing.id)).value.vendor_id;
      const listingReport = {url:origin + '/listings/' + listing.id,reason:'Please review the listing.'};
      const sellerReport = {url:origin + '/vendors/' + vendor,reason:'Please review the seller.'};
      await reporter(submit, {...listingReport,url:'https://mercado.bittrees.org/listings/'+listing.id}, 400);
      await reporter(submit, listingReport, 403, {origin:'https://example.org'});
      await reporter(submit, {...listingReport,url:origin+'/listings/'+randomUUID()}, 404);
      await reporter(submit, listingReport, 201);
      await reporter(submit, listingReport, 201);
      await reporter(submit, sellerReport, 201);
      await reporter(submit, {...sellerReport,reason:'Rate limited.'}, 201);
      await reporter(submit, {...sellerReport,reason:'Another report.'}, 429);
      await anon('listing?id='+listing.id);
      await reporter(queue, undefined, 401);
      await stranger(queue, undefined, 403);
      authority = 'valid';
      const reports = (await stranger(queue)).value.items;
      assert.equal(reports.length,3);
      const listingRow = reports.find(report => report.target_kind==='listing');
      assert.equal(listingRow.can_hide, true);
      assert.equal(listingRow.reporter_id, undefined);
      const vendorRow = reports.find(report => report.target_kind==='vendor');
      const visibility = {id:listingRow.id,outcome:'hide',reason:'Hide after review.'};
      for (const mode of ['absent','mercado','expired']) {
        authority = mode;
        await stranger(review, visibility, 403);
      }
      authority = 'valid';
      await stranger(review, {...visibility,id:vendorRow.id}, 409);
      for (const entry of reports.filter(report => report.target_kind==='vendor')) {
        await stranger(review, {id:entry.id,outcome:'reviewed',reason:'Profile checked.'});
      }
      await stranger(review, visibility);
      await stranger(review, visibility, 409);
      await anon('listing?id='+listing.id,undefined,404);
      assert.deepEqual((await stranger(queue)).value.items,[]);
      await stranger('moderate',{id:listing.id,hidden:false,reason:'Review complete; restore listing.'});
      await anon('listing?id='+listing.id);
      assert.equal((await sql`SELECT COUNT(*)::int AS count FROM adega.moderation_audit
        WHERE listing_id=${listing.id} AND reason='Hide after review.'`)[0].count,1);
      assert.equal((await discover('/report?listing='+listing.id)).headers.get('x-robots-tag'),'noindex');
      authority = 'absent';
    });

    await t.test('page cursors yield nonoverlapping results without a catalog-wide response', async () => {
      await Promise.all(Array.from({length: 25}, (_, i) => seller('listings',
        {...details, title: 'Tool listing ' + i, market: market.id, category: category.id}, 201)));
      const first = (await anon('listings')).value;
      assert.equal(first.items.length, 24);
      const second = (await anon('listings?before=' + first.next)).value;
      assert.equal(second.items.length, 2);
      assert.equal(new Set([...first.items, ...second.items].map(item => item.id)).size, 26);
      await anon('listings?before=9999999999999999999', undefined, 400);
    });

    await t.test('seller blocks apply across listings, reports limit evidence, and email forwarding is opt-in', async () => {
      await anon('chat-forward',undefined,401);
      await seller('chat-forward',{enabled:true},403);
      const issued=(await email('auth/email',{email:'buyer@example.org',locale:'pt-PT'})).value;
      await email('auth/verify-email',{...issued,code});
      assert.deepEqual((await email('chat-forward')).value,{eligible:true,enabled:false});
      await email('chat-forward',{enabled:true});
      const spam={listing:listing.id,message:'Unwanted sales message',messageId:randomUUID()};
      const thread=(await email('contact',spam,201)).value.thread_id;
      const reply={thread,message:'Only the recipient gets this copy.',messageId:randomUUID()};
      await seller('reply',reply,201);
      await seller('reply',reply,201);
      assert.equal(forwarded.length,1);
      assert.equal(forwarded[0].to,'buyer@example.org');
      assert.match(forwarded[0].text,new RegExp(thread));
      assert.match(forwarded[0].text,/Only the recipient gets this copy/);
      await email('chat-forward',{enabled:false});
      await seller('reply',{...reply,messageId:randomUUID()},201);
      assert.equal(forwarded.length,1);
      await email('chat-block',{thread,blocked:true},404);
      await stranger('chat-report',{thread,message:spam.messageId,reason:'Spam'},404);
      await seller('chat-report',{thread,message:reply.messageId,reason:'Spam'},404);
      await seller('chat-report',{thread,message:spam.messageId,reason:'Spam'});
      await seller('chat-report',{thread,message:spam.messageId,reason:'Spam'});
      await seller('chat-block',{thread,blocked:true});
      const other=(await anon('listings')).value.items.find(item=>item.id!==listing.id);
      await email('contact',{...spam,listing:other.id,messageId:randomUUID()},404);
      await email('reply',{...reply,messageId:randomUUID()},404);
      await email('listing-contact?id='+other.id,undefined,404);
      assert.equal((await email('thread?id='+thread)).value.blocked,true);
      assert.equal((await seller('thread?id='+thread)).value.reported,true);
      await stranger('spam-reports',undefined,403);
      authority='valid';
      const reports=(await stranger('spam-reports')).value.items;
      assert.equal(reports.length,1);
      assert.equal(reports[0].message_excerpt,spam.message);
      assert.equal(reports[0].buyer_id,undefined);
      assert.match(reports[0].account_reference,/^[a-f0-9]{16}$/);
      await stranger('review-report',{id:reports[0].id});
      assert.deepEqual((await stranger('spam-reports')).value.items,[]);
      authority='absent';
      await seller('chat-block',{thread,blocked:false});
      await email('reply',{...reply,messageId:randomUUID()},201);
    });

    await t.test('a wallet verifies a private forwarding address on its current inbox', async () => {
      const address = 'wallet-inbox@example.org';
      const otherSession = client('192.0.2.7');
      await signIn(otherSession,buyerWallet);
      await anon('contact-email/send',{purpose:'forwarding',email:address},401);
      await buyer('chat-forward',{enabled:true},403);
      const issued = (await buyer('contact-email/send',{purpose:'forwarding',email:address})).value;
      const proof = {purpose:'forwarding',...issued,code};
      await otherSession('contact-email/verify',proof,401);
      await buyer('contact-email/verify',{...proof,code:code==='00000000'?'11111111':'00000000'},401);
      const before = (await buyer('inbox')).value;
      await buyer('contact-email/verify',proof);
      await buyer('contact-email/verify',proof,401);
      assert.deepEqual((await buyer('inbox')).value,before);
      assert.deepEqual((await buyer('chat-forward')).value,{eligible:true,enabled:false,canVerifyEmail:true,email:address});
      await buyer('chat-forward',{enabled:true});
      const deliveryCount = forwarded.length;
      const thread = (await buyer('contact',{listing:listing.id,message:'Can I see the label?',messageId:randomUUID()},201)).value.thread_id;
      await seller('reply',{thread,message:'Yes, this afternoon.',messageId:randomUUID()},201);
      assert.equal(forwarded.length,deliveryCount+1);
      assert.equal(forwarded.at(-1).to,address);
      assert.equal((await buyer('listing-contact?id='+listing.id)).value.options.email,undefined);
      await buyer('chat-forward',{removeEmail:true});
      await seller('reply',{thread,message:'Another time is possible.',messageId:randomUUID()},201);
      assert.equal(forwarded.length,deliveryCount+1);
      assert.deepEqual((await buyer('chat-forward')).value,{eligible:false,enabled:false,canVerifyEmail:true,email:null});
      assert.equal((await otherSession('session')).value.account.seller_name,null);
    });

    await t.test('cart resolves only public listings and groups by seller without exposing private identities', async () => {
      const other = (await stranger('listings',{...details,title:'Other seller item',market:market.id,category:category.id},201)).value;
      const same = (await seller('listings',{...details,title:'Same seller item',price:'15.00',currency:'USD',
        market:market.id,category:category.id},201)).value;
      const draft = (await stranger('create-draft',{id:randomUUID()},201)).value;
      await stranger('seller',{name:'Fixture Wine Shop'});
      const read = 'cart-items?ids=' + [listing.id,listing.id.toUpperCase(),same.id,other.id,draft.id,randomUUID()].join(',');
      const response = (await anon(read)).value.items;
      assert.equal(response.length,3);
      const rows = new Map(response.map(row=>[row.id,row]));
      assert.equal(rows.get(listing.id).seller_group,rows.get(same.id).seller_group);
      assert.notEqual(rows.get(listing.id).seller_group,rows.get(other.id).seller_group);
      assert.equal(rows.get(listing.id).seller_name,rows.get(other.id).seller_name);
      assert.equal(rows.get(same.id).currency,'USD');
      assert.equal(rows.get(same.id).price,'15.00');
      assert.equal(rows.get(other.id).seller_id,undefined);
      assert.equal(rows.get(other.id).identity,undefined);
      await seller('listing-state',{...same,action:'pause'});
      assert.equal((await anon(read)).value.items.length,2);
      assert.deepEqual((await anon('cart-items')).value,{items:[]});
      await anon('cart-items?ids=bad-id',undefined,400);
      await anon('cart-items?ids='+Array(41).fill(listing.id).join(','),undefined,400);
    });

    await t.test('currency and precision survive draft, publication, cart and discovery',async()=>{
      const currencySeller = client('192.0.2.8');
      await signIn(currencySeller,wallet());
      await currencySeller('seller',{name:'Currency test shop'});
      const placement = {market:market.id,category:category.id};
      const draft = (await currencySeller('create-draft',{id:randomUUID()},201)).value;
      const input = {...details,...placement,...draft,currency:'ETH',price:'0.000000000000000001'};
      await currencySeller('save-draft',{...input,price:'0.0000000000000000001'},400);
      const saved = (await currencySeller('save-draft',input)).value;
      assert.equal((await currencySeller('my-listing?id='+draft.id)).value.price,input.price);
      const published = (await currencySeller('publish-draft',{...input,...saved})).value;
      const btc = (await currencySeller('listings',{...details,...placement,currency:'BTC',price:'0.00000001'},201)).value;
      const sats = (await currencySeller('listings',{...details,...placement,currency:'SATS',price:'2100000000000000'},201)).value;
      const yen = (await currencySeller('listings',{...details,...placement,currency:'JPY',price:'1000'},201)).value;
      await currencySeller('listings',{...details,...placement,currency:'SATS',price:'2.5'},400);
      await currencySeller('listings',{...details,...placement,currency:'BTC',price:'0.000000001'},400);
      const cart = (await anon('cart-items?ids='+[published.id,btc.id,sats.id,yen.id].join(','))).value;
      assert.deepEqual(Object.fromEntries(cart.items.map(item=>[item.currency,item.price])),
        {ETH:input.price,BTC:'0.00000001',SATS:'2100000000000000',JPY:'1000'});
      const ethPage = await (await discover('/listings/'+published.id)).text();
      assert.ok(ethPage.includes(input.price+' ETH'));
      assert.doesNotMatch(ethPage,/"priceCurrency":"ETH"/);
      const yenPage = await (await discover('/listings/'+yen.id)).text();
      assert.match(yenPage,/"priceCurrency":"JPY"/);
    });

    await t.test('approved imports publish one owned listing and retry without duplicates', async () => {
      const importer = client('192.0.2.92');
      await signIn(importer,wallet());
      const id = randomUUID();
      const input = {...details,id,market:market.id,category:category.id,title:'CSV toolbox',
        country:'PT',city:'Lisbon',pickup_area:'Near the station',shipping:true};
      await anon('listings',input,401);
      await importer('listings',input,403);
      await importer('seller',{name:'Import test shop'});
      await importer('listings',{...input,category:randomUUID()},400);
      assert.deepEqual((await importer('my-listings')).value.items,[]);
      const first = (await importer('listings',input,201)).value;
      assert.equal(first.id,id);
      assert.deepEqual((await importer('listings',{...input,title:'Retry'})).value,first);
      await stranger('listings',input,409);
      const items = (await importer('my-listings')).value.items;
      assert.equal(items.length,1);
      assert.equal(items[0].title,'CSV toolbox');
      const listing = (await anon('listing?id='+id)).value;
      assert.equal(listing.shipping,true);
      assert.equal(listing.pickup_area,'Near the station');
      const draftId = randomUUID();
      await importer('create-draft',{id:draftId},201);
      await importer('listings',{...input,id:draftId},409);
      assert.equal((await importer('my-listing?id='+draftId)).value.status,'draft');
    });
  } finally {
    await pool?.end();
    if (started) dbTool('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']);
    rmSync(dir, {recursive: true, force: true});
  }
});
