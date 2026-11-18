import {domainToASCII} from 'node:url';
import {quota} from './accounts.mjs';
import {id} from './catalog.mjs';
import {problem, result} from './http.mjs';
import {socialProfileLink,socialProfiles} from '../shared/social-profiles.mjs';

const phoneNumber = /^\+[1-9]\d{6,14}$/;
const emailLocalPart = /^[\p{L}\p{M}\p{N}.!#$%&'*+/=?^_`{|}~-]{1,64}$/u;
const emailDomain = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
const telegramUsername = /^[a-z][a-z0-9_]{2,31}$/i;
const wechatId = /^[a-z0-9_-]{2,64}$/i;
const signalUsernameLink = /^https:\/\/signal\.me\/#eu\/[A-Za-z0-9_-]{16,200}$/;

function field(options, key, error) {
  const value = options[key] ?? '';
  if (typeof value !== 'string' || value.length > 254 || !value.isWellFormed() ||
      /[\u0000-\u001f\u007f]/.test(value)) throw problem(400, error);
  return value.trim();
}

export function contactEmail(options) {
  const value = field(options, 'email', 'Enter a valid contact email.');
  if (!value) return '';
  const [local, domain, extra] = value.split('@');
  if (!domain || extra !== undefined || !emailLocalPart.test(local) ||
      local.startsWith('.') || local.endsWith('.') || local.includes('..') ||
      /[^\p{L}\p{M}\p{N}.-]/u.test(domain)) throw problem(400, 'Enter a valid contact email.');
  const asciiDomain = domainToASCII(domain);
  if (!emailDomain.test(asciiDomain) || local.length + asciiDomain.length + 1 > 254) {
    throw problem(400, 'Enter a valid contact email.');
  }
  return local + '@' + asciiDomain;
}

function settingsInput(body) {
  const {options, version} = body;
  if (!options || typeof options !== 'object' || Array.isArray(options) ||
      !Number.isInteger(version) || version < 0 || version >= 2147483647) {
    throw problem(400, 'Reload your contact options and try again.');
  }
  const email = contactEmail(options);

  const whatsappInput = field(options, 'whatsapp', 'Enter an international WhatsApp number or a wa.me link.');
  const whatsapp = whatsappInput.replace(/^https:\/\/wa\.me\/([1-9]\d{6,14})\/?$/i, '+$1').replace(/[ ().-]/g, '');
  if (whatsappInput && !phoneNumber.test(whatsapp)) {
    throw problem(400, 'Enter an international WhatsApp number or a wa.me link.');
  }

  const telegramInput = field(options, 'telegram', 'Enter a Telegram username or a t.me profile link.');
  const telegram = telegramInput.replace(/^https:\/\/t\.me\/([a-z0-9_]+)\/?$/i, '$1').replace(/^@/, '');
  if (telegramInput && !telegramUsername.test(telegram)) {
    throw problem(400, 'Enter a Telegram username or a t.me profile link.');
  }

  const wechat = field(options, 'wechat', 'Enter a valid WeChat ID.');
  if (wechat && !wechatId.test(wechat)) throw problem(400, 'Enter a valid WeChat ID.');

  const smsInput = field(options, 'sms', 'Enter an international SMS number.');
  const sms = smsInput.replace(/[ ().-]/g, '');
  if (smsInput && !phoneNumber.test(sms)) throw problem(400, 'Enter an international SMS number.');

  const signal = field(options, 'signal', 'Paste a Signal username link.');
  if (signal && !signalUsernameLink.test(signal)) throw problem(400, 'Paste a Signal username link.');

  const saved = {email,whatsapp,telegram,wechat,sms,signal};
  for (const channel of Object.keys(socialProfiles)) {
    const value = field(options,channel,'Enter a valid profile link or username.');
    if (!value) continue;
    const link = socialProfileLink(channel,value);
    if (!link) throw problem(400,'Enter a valid profile link or username.');
    saved[channel] = link;
  }
  return Object.fromEntries(Object.entries(saved).filter(([,value])=>value));
}

function verificationState(row) {
  const {email_verified,verified_channels,...value} = row;
  return {...value,...(email_verified && {emailVerified:true}),
    ...(verified_channels?.length && {verifiedChannels:verified_channels})};
}

export async function sellerContactSettings(sql, account, body) {
  if (!account.seller_name) throw problem(403, 'Create a seller profile first');
  if (body === null) {
    const [settings] = await sql`SELECT contact_options AS options,contact_version AS version,
      contact_options->>'email' IN (identity,verified_contact_email) AS email_verified
      FROM kioski.accounts WHERE id=${account.id}`;
    return result(verificationState(settings));
  }
  const options = settingsInput(body);
  await quota(sql, 'seller-contact:' + account.id, 20, 3600);
  const [saved] = await sql`WITH updated AS (
    UPDATE kioski.accounts SET contact_options=${JSON.stringify(options)}::jsonb,
      contact_version=contact_version+1, verified_contact_email=
        CASE WHEN verified_contact_email=${options.email || null} THEN verified_contact_email ELSE NULL END
      WHERE id=${account.id} AND contact_version=${body.version} AND seller_name IS NOT NULL
      RETURNING id,contact_options AS options,contact_version AS version,
        contact_options->>'email' IN (identity,verified_contact_email) AS email_verified
  ), revoked AS (
    DELETE FROM kioski.seller_channel_verification v USING updated
      WHERE v.account_id=updated.id AND updated.options->>v.channel IS DISTINCT FROM v.target
  ) SELECT options,version,email_verified FROM updated`;
  if (!saved) throw problem(409, 'Contact options changed. Reload and try again.');
  return result(verificationState(saved));
}

export async function listingContactOptions(sql, account, query) {
  const listing = id(query.get('id'));
  await quota(sql, 'listing-contact:' + account.id, 60, 3600);
  const [row] = await sql`SELECT a.contact_options AS options,
    a.contact_options->>'email' IN (a.identity,a.verified_contact_email) AS email_verified,
    ARRAY(SELECT v.channel FROM kioski.seller_channel_verification v WHERE v.account_id=a.id
      AND v.verified_at IS NOT NULL AND a.contact_options->>v.channel=v.target ORDER BY v.channel) AS verified_channels
    FROM kioski.listings l
    JOIN kioski.accounts a ON a.id=l.seller_id
    WHERE l.id=${listing} AND l.status='active' AND NOT l.moderated
      AND NOT EXISTS (SELECT FROM kioski.chat_relationships r
        WHERE r.seller_id=l.seller_id AND r.buyer_id=${account.id} AND r.blocked)`;
  if (!row) throw problem(404, 'Listing unavailable');
  const options = {...row.options};
  if (!row.email_verified) delete options.email;
  return result(verificationState({...row, options}));
}
