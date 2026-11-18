import {readListingPhoto,uploadListingPhoto} from './listing-photos.mjs';
import {readVendorPhoto,updateVendorPhoto} from './vendor-photo.mjs';
import {createPhotoPinner} from './photo-ipfs.mjs';
import {safeOrigin} from '../shared/sso/client.mjs';
import {accounts, quota} from './accounts.mjs';
import {field, id, publicCatalog, sellerCatalog} from './catalog.mjs';
import {contact} from './contact.mjs';
import {createChatForwarder,forwardSettings,moderationReports,sellerChatAction} from './chat-safety.mjs';
import {listingContactOptions, sellerContactSettings} from './seller-contact.mjs';
import {verifyContactEmail} from './contact-email.mjs';
import {sellerVerification} from './seller-verification.mjs';
import {flagListing, listingReports} from './listing-reports.mjs';
import {reviewPublicReports, submitPublicReport} from './public-reports.mjs';
import {rating} from './ratings.mjs';
import {socialOAuth} from './social-oauth.mjs';
import {input, problem, result} from './http.mjs';
import {isAppearance} from '../shared/appearance.mjs';
import {canModerate, staffDecision} from './permissions.mjs';
import {managementAccess, prepareRoleChange} from './role-management.mjs';
import {agentAccess} from './agent-access.mjs';
import {kioskiMcp} from './mcp.mjs';

const publicReads = ['market','markets','categories','listing','listings','cart-items','vendor'];
const sellerReads = ['my-markets','my-listings','my-listing'];
const sellerWrites = ['seller','markets','update-market','categories','listings','update-listing','create-draft','save-draft','publish-draft','listing-state','delete-draft'];
const authWrites = ['auth/email','auth/verify-email','auth/nonce','auth/wallet','auth/logout'];

export function createApp({sql, origin = 'https://kioski.bittrees.org', env = process.env, fetcher = fetch}) {
  safeOrigin(origin);
  const auth = accounts({sql, origin, env, fetcher});
  const forward = createChatForwarder(sql,origin,env,fetcher,auth.emailEnabled);
  const pinPhotos = createPhotoPinner(sql,env,fetcher);
  const social = socialOAuth(sql,origin,env,fetcher);
  const verification = sellerVerification(sql,env,fetcher,social.available);
  const rolesConfigured = env.KIOSKI_ROLES_ENABLED === '1' && Boolean(env.ROLES_ECOSYSTEM_REQUEST_PRIVATE_KEY &&
    env.ROLES_ECOSYSTEM_DECISION_PUBLIC_KEY && env.ROLES_FEED_SUBJECT_SECRET);
  const listingFlags = rolesConfigured && env.KIOSKI_LISTING_FLAGS_ENABLED === '1';

  return async request => {
    const url = new URL(request.url);
    const route = url.pathname.replace(/^\/api\//, '');
    const read = request.method === 'GET';
    try {
      if (url.origin !== origin) throw problem(403, 'Request origin rejected');
      if (route === 'mcp') return await kioskiMcp({sql,request,forward,pinPhotos});
      if (route.startsWith('sso/')) return auth.sso(request);
      if (!read && request.method !== 'POST') throw problem(405, 'Method not allowed');
      if (!read && route==='seller-verification/telegram') return await verification.telegram(request);
      if (!read && (request.headers.get('origin') !== origin || request.headers.get('sec-fetch-site') === 'cross-site')) {
        throw problem(403, 'Request origin rejected');
      }
      if (read && route === 'health') {
        const [row] = await sql`SELECT version FROM kioski.schema_version WHERE version=15`;
        return result({ok: !!row}, row ? 200 : 503);
      }
      if (read && route === 'shared-roles-health') {
        return result({protocol:'bittrees-roles-ecosystem-v1',project:'kioski',
          configured:rolesConfigured});
      }
      if (read && route === 'vendor-photo') return await readVendorPhoto(sql, url.searchParams);
      if (read && publicReads.includes(route)) return await publicCatalog(sql, route, url.searchParams);
      if (!read && authWrites.includes(route)) return await auth.auth(route.slice(5), request, await input(request));
      if (!read && route === 'public-report') return await submitPublicReport(sql, request, await input(request), origin);
      const account = await auth.current(request);
      const socialCallback = /^social-verification\/(facebook|instagram|twitter)\/callback$/.exec(route);
      if (read && socialCallback) return await social.finish(account,socialCallback[1],url.searchParams);
      if (read && route === 'listing-photo') return await readListingPhoto(sql, account, url.searchParams);
      if (read && route === 'session') return result({
        account: account ? {seller_name: account.seller_name,
          ...(account.appearance && {appearance:account.appearance}),
          ...(account.seller_name && {vendor_id:account.vendor_id,vendor_bio:account.vendor_bio,
            vendor_website:account.vendor_website,vendor_photo_id:account.vendor_photo_id})} : null,
        signIn: {wallet: auth.walletEnabled, email: auth.emailEnabled}, moderation: env.KIOSKI_ROLES_ENABLED === '1',
        listingFlags, photos: true, ipfsPhotos: Boolean(pinPhotos)
      });
      if (!account) throw problem(401, 'Sign in to continue');
      if (route === 'settings/agent-access') return await agentAccess(sql,request,account);
      if (!read && route === 'settings/appearance') {
        const {appearance} = await input(request);
        if (!isAppearance(appearance)) throw problem(400, 'Choose Light, Dark, or System.');
        await quota(sql, 'appearance:' + account.id, 60, 3600);
        const [settings] = await sql`UPDATE kioski.accounts SET appearance=${appearance}
          WHERE id=${account.id} RETURNING appearance`;
        return result(settings);
      }
      if (!read && route === 'vendor-photo') return await updateVendorPhoto(sql, account, request, false);
      if (!read && route === 'remove-vendor-photo') {
        await input(request);
        return await updateVendorPhoto(sql, account, request, true);
      }
      if (route === 'rating') return await rating(sql,account,url.searchParams,read?null:await input(request));
      if (!read && route === 'upload-listing-photo') return await uploadListingPhoto(sql, account, request, url.searchParams);
      if ((read && route === 'roles/access') || (!read && route === 'roles/change')) {
        let decision = null;
        if (env.KIOSKI_ROLES_ENABLED === '1' && (read || /^0x[a-f0-9]{40}$/.test(account.identity))) {
          await quota(sql, 'roles:' + account.id, 20, 600);
          decision = await staffDecision(account, env, fetcher).catch(() => null);
        }
        const access = managementAccess(account.identity, decision);
        return result(read ? {...access,moderation:canModerate(decision,account.identity)} :
          prepareRoleChange(access, await input(request), Date.now(), env.ROLES_FEED_SUBJECT_SECRET));
      }
      if (route === 'seller-contact') return await sellerContactSettings(sql, account, read ? null : await input(request));
      if (!read && route==='social-verification/start') return await social.start(account,await input(request));
      if (route==='seller-verification') return await verification.seller(account,read?null:await input(request));
      if (!read && (route==='contact-email/send' || route==='contact-email/verify')) {
        return await verifyContactEmail(sql,auth,account,request,await input(request),route==='contact-email/verify');
      }
      if (read && route === 'listing-contact') return await listingContactOptions(sql, account, url.searchParams);
      if (route==='chat-forward') return await forwardSettings(sql,account,read?null:await input(request),Boolean(forward));
      if (!read && ['chat-block','chat-report'].includes(route)) return await sellerChatAction(sql,route,account,await input(request));
      if (!read && route === 'flag-listing' && listingFlags) {
        return await flagListing(sql,account,await input(request));
      }
      if ((read && route === 'public-reports') || (!read && route === 'review-public-report')) {
        await quota(sql, 'public-report:review:' + account.id, 40, 600);
        const decision = await staffDecision(account, env, fetcher).catch(() => null);
        if (!canModerate(decision,account.identity)) throw problem(403, 'Kioski catalog authority required');
        return await reviewPublicReports(sql, account, url.searchParams, read ? null : await input(request), decision.expiresAt);
      }
      if ((read && ['listing-reports','review-listing-photo'].includes(route)) || (!read && route === 'review-listing-report')) {
        if (route !== 'review-listing-photo') await quota(sql,'listing:report-review:'+account.id,40,600);
        const decision = await staffDecision(account,env,fetcher).catch(() => null);
        if (!canModerate(decision,account.identity)) throw problem(403,'Kioski catalog authority required');
        if (route === 'review-listing-photo') return await readListingPhoto(sql,account,url.searchParams,decision.expiresAt);
        return await listingReports(sql,account,url.searchParams,read?null:await input(request),decision.expiresAt);
      }
      if ((read&&route==='spam-reports')||(!read&&route==='review-report')) {
        await quota(sql,'chat:report-review:'+account.id,40,600);
        const decision = await staffDecision(account,env,fetcher).catch(()=>null);
        if (!canModerate(decision,account.identity)) throw problem(403,'Kioski catalog authority required');
        return await moderationReports(sql,route,account,url.searchParams,read?null:await input(request),decision.expiresAt);
      }
      if (read && sellerReads.includes(route)) return await sellerCatalog(sql, route, account, null, url.searchParams);
      if (!read && sellerWrites.includes(route)) return await sellerCatalog(sql, route, account, await input(request), null, pinPhotos);
      if ((read && ['inbox','thread'].includes(route)) || (!read && ['contact','reply','chat-folder'].includes(route))) {
        return await contact(sql, route, account, read ? null : await input(request), url.searchParams,forward);
      }
      if (!read && route === 'moderate') {
        const body = await input(request);
        const listing = id(body.id);
        const reason = field(body.reason, 500);
        if (typeof body.hidden !== 'boolean') throw problem(400, 'Choose a visibility action');
        await quota(sql, 'moderate:' + account.id, 40, 600);
        const decision = await staffDecision(account, env, fetcher).catch(() => null);
        if (!canModerate(decision, account.identity)) throw problem(403, 'Kioski catalog authority required');
        const [row] = await sql`WITH changed AS (
          UPDATE kioski.listings SET moderated=${body.hidden},version=version+1
          WHERE id=${listing} AND moderated<>${body.hidden} AND pending_flag IS NULL
            AND clock_timestamp()<to_timestamp(${decision.expiresAt / 1000})
          RETURNING id
        ) INSERT INTO kioski.moderation_audit (actor_id,listing_id,hidden,reason)
          SELECT ${account.id},id,${body.hidden},${reason} FROM changed RETURNING listing_id`;
        if (!row) throw problem(409, 'Visibility did not change. Refresh and try again.');
        return result(row);
      }
      throw problem(404, 'Page not found');
    } catch (error) {
      if (error.status >= 400 && error.status < 500) return result({error: error.message}, error.status);
      if (error.status === 503) return result({error: error.message}, 503);
      if (error.code === '23505') return result({error: 'That address or category name is already in use'}, 409);
      if (error.code === '23503' || error.code === '23514' || error.code === '22P02') {
        return result({error: 'Check the selected market, category, and listing details'}, 400);
      }
      console.error('Kioski request failed', {code: error.code || 'internal'});
      return result({error: 'Kioski is temporarily unavailable'}, 503);
    }
  };
}
