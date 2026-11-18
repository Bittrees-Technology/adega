import {randomInt} from 'node:crypto';
import {parseSiweMessage, createSiweMessage} from 'viem/siwe';
import {verifyMessage} from 'viem';
import {hash, token} from './security.mjs';
import {cookie, createSsoClient, equal, identity, readCookie} from '../shared/sso/client.mjs';
import {problem, result} from './http.mjs';
import {verificationEmail} from './verification-email.mjs';

const week = 604800;
const sessionName = 'kioski';
const challengeName = 'kioski-wallet';

export async function quota(sql, key, max, seconds) {
  const [row] = await sql`
    INSERT INTO kioski.quotas (key,expires_at,used)
    VALUES (${hash(key)},now()+make_interval(secs=>${seconds}),1)
    ON CONFLICT (key) DO UPDATE SET
      used=CASE WHEN kioski.quotas.expires_at<=now() THEN 1 ELSE kioski.quotas.used+1 END,
      expires_at=CASE WHEN kioski.quotas.expires_at<=now() THEN EXCLUDED.expires_at ELSE kioski.quotas.expires_at END
    WHERE kioski.quotas.expires_at<=now() OR kioski.quotas.used<${max}
    RETURNING used`;
  if (!row) throw problem(429, 'Too many requests. Try again later.');
}

export function accounts({sql, origin, env, fetcher}) {
  const dailyEmail = Number(env.KIOSKI_EMAIL_DAILY_LIMIT);
  const emailKey = env.KIOSKI_EMAIL_API_KEY || env.RESEND_API_KEY;
  const emailEnabled = !!(emailKey && env.KIOSKI_EMAIL_FROM &&
    Number.isInteger(dailyEmail) && dailyEmail > 0 && dailyEmail <= 100);
  const walletEnabled = env.KIOSKI_WALLET_ENABLED === '1';
  const sessionKey = request => readCookie(request, sessionName, origin);

  async function current(request) {
    const key = sessionKey(request);
    if (!/^[a-f0-9]{64}$/.test(key)) return null;
    const [row] = await sql`SELECT a.id,a.identity,a.seller_name,a.vendor_id,a.vendor_bio,a.vendor_website,a.vendor_photo_id,a.appearance,s.auth_time
      FROM kioski.sessions s JOIN kioski.accounts a ON a.id=s.account_id
      WHERE s.hash=${hash(key)} AND s.expires_at>now()`;
    return row ? {...row, key, authTime: new Date(row.auth_time).getTime()} : null;
  }

  async function establish(subject, authTime) {
    const age = Math.min(week, Math.floor((authTime + week * 1000 - Date.now()) / 1000));
    if (age <= 0) throw problem(401, 'Sign in again');
    const key = token();
    await sql`WITH account AS (
      INSERT INTO kioski.accounts (identity) VALUES (${subject})
      ON CONFLICT (identity) DO UPDATE SET identity=EXCLUDED.identity RETURNING id
    )
    INSERT INTO kioski.sessions (hash,account_id,auth_time,expires_at)
      SELECT ${hash(key)},id,to_timestamp(${authTime / 1000}),to_timestamp(${(authTime + week * 1000) / 1000})
      FROM account`;
    return {key, cookies: [cookie(sessionName, key, age, origin)]};
  }

  const sso = createSsoClient({
    clientId: 'kioski', origin, issuer: 'https://roles.bittrees.org',
    secret: env.BITTREES_SSO_CLIENT_SECRET, enabled: env.BITTREES_SSO_ENABLED === '1',
    cookiePrefix: 'bt-kioski-sso', fetcher, adapter: {current, establish}
  });

  async function sendEmailCode(request, email, locale, store, purpose = 'sign-in') {
    if (!emailEnabled) throw problem(503, 'Email verification is unavailable.');
    const ip = request.headers.get('x-vercel-forwarded-for')?.slice(0, 80) || 'shared';
    await quota(sql, 'email:ip:' + ip, 5, 600);
    await quota(sql, 'email:address:' + email.toLowerCase(), 4, 600);
    await quota(sql, 'email:global', dailyEmail, 86400);
    const challenge = token();
    const code = String(randomInt(100000000)).padStart(8, '0');
    await store(hash(challenge), hash(challenge + ':' + code));
    const response = await fetcher('https://api.resend.com/emails', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
      headers: {'content-type': 'application/json', authorization: 'Bearer ' + emailKey},
      body: JSON.stringify({from: env.KIOSKI_EMAIL_FROM, to: email, ...verificationEmail(locale, code, purpose)})
    });
    if (!response.ok) throw problem(503, 'Could not send a code. Try again later.');
    return challenge;
  }

  async function auth(route, request, body) {
    if (route === 'logout') {
      const key = sessionKey(request);
      if (/^[a-f0-9]{64}$/.test(key)) await sql`DELETE FROM kioski.sessions WHERE hash=${hash(key)}`;
      return result({ok: true}, 200, [
        cookie(sessionName, '', 0, origin),
        cookie('bt-kioski-sso-skip', '1', week, origin),
        cookie('bt-kioski-sso-published', '', 0, origin)
      ]);
    }
    const ip = request.headers.get('x-vercel-forwarded-for')?.slice(0, 80) || 'shared';
    if (route === 'email') {
      if (!emailEnabled) throw problem(503, 'Email sign-in is unavailable');
      let email;
      try { email = identity(body.email); } catch { throw problem(400, 'Enter a valid email address'); }
      if (!email.includes('@')) throw problem(400, 'Enter a valid email address');
      const challenge = await sendEmailCode(request,email,body.locale,(challengeHash,proofHash) =>
        sql`INSERT INTO kioski.challenges (hash,purpose,identity,proof_hash,expires_at)
          VALUES (${challengeHash},'email',${email},${proofHash},now()+interval '10 minutes')`);
      return result({challenge});
    }
    if (route === 'verify-email') {
      if (!emailEnabled) throw problem(503, 'Email sign-in is unavailable');
      const {challenge, code} = body;
      if (typeof challenge !== 'string' || typeof code !== 'string' ||
          !/^[a-f0-9]{64}$/.test(challenge) || !/^[0-9]{8}$/.test(code)) throw problem(401, 'Invalid or expired code');
      const challengeHash = hash(challenge);
      const proofHash = hash(challenge + ':' + code);
      const [attempt] = await sql`UPDATE kioski.challenges SET attempts=attempts+1
        WHERE hash=${challengeHash} AND purpose='email' AND attempts<5 AND expires_at>now()
        RETURNING proof_hash`;
      if (!attempt || !equal(attempt.proof_hash, proofHash)) throw problem(401, 'Invalid or expired code');
      const [proof] = await sql`DELETE FROM kioski.challenges WHERE hash=${challengeHash}
        AND purpose='email' AND proof_hash=${proofHash} AND expires_at>now() RETURNING identity`;
      if (!proof) throw problem(401, 'Invalid or expired code');
      return result({ok: true}, 200, (await establish(proof.identity, Date.now())).cookies);
    }
    if (route === 'nonce') {
      if (!walletEnabled) throw problem(503, 'Wallet sign-in is unavailable');
      await quota(sql, 'wallet:ip:' + ip, 20, 600);
      const nonce = token();
      const issuedAt = new Date();
      await sql`INSERT INTO kioski.challenges (hash,purpose,expires_at)
        VALUES (${hash(nonce)},'wallet',now()+interval '5 minutes')`;
      return result({nonce, domain: new URL(origin).host, uri: origin, issuedAt},
        200, [cookie(challengeName, nonce, 300, origin)]);
    }
    if (route === 'wallet') {
      if (!walletEnabled) throw problem(503, 'Wallet sign-in is unavailable');
      const {message, signature} = body;
      const nonce = readCookie(request, challengeName, origin);
      if (!/^[a-f0-9]{64}$/.test(nonce) || typeof message !== 'string' || message.length > 1500 ||
          typeof signature !== 'string' || !/^0x[a-fA-F0-9]{130}$/.test(signature)) throw problem(401, 'Invalid wallet proof');
      const nonceHash = hash(nonce);
      const [attempt] = await sql`UPDATE kioski.challenges SET attempts=attempts+1
        WHERE hash=${nonceHash} AND purpose='wallet' AND attempts<5 AND expires_at>now() RETURNING hash`;
      if (!attempt) throw problem(401, 'Request a new wallet challenge');
      let subject;
      try {
        const parsed = parseSiweMessage(message);
        const expected = createSiweMessage({
          address: parsed.address, domain: new URL(origin).host, uri: origin, nonce, chainId: 1,
          issuedAt: parsed.issuedAt, version: '1', statement: 'Sign in to Kioski.'
        });
        if (message === expected && Math.abs(Date.now() - parsed.issuedAt.getTime()) <= 300000 &&
            await verifyMessage({address: parsed.address, message, signature})) subject = identity(parsed.address);
      } catch {
        // Malformed and rejected proofs share the same response.
      }
      if (!subject) throw problem(401, 'Invalid wallet proof');
      const [proof] = await sql`DELETE FROM kioski.challenges WHERE hash=${nonceHash}
        AND purpose='wallet' AND expires_at>now() RETURNING hash`;
      if (!proof) throw problem(401, 'Request a new wallet challenge');
      const established = await establish(subject, Date.now());
      return result({ok: true}, 200, [...established.cookies, cookie(challengeName, '', 0, origin)]);
    }
    throw problem(404, 'Page not found');
  }

  return {current, sso, auth, sendEmailCode, emailEnabled, walletEnabled};
}
