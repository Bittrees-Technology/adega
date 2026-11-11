import {randomInt,randomUUID} from 'node:crypto';
import {equal} from '../shared/sso/client.mjs';
import {quota} from './accounts.mjs';
import {id} from './catalog.mjs';
import {input,problem,result} from './http.mjs';
import {hash,token} from './security.mjs';
import {manualVerificationChannels} from '../shared/social-profiles.mjs';

const channels = ['sms','whatsapp','telegram',...manualVerificationChannels];
const phone = /^\+[1-9]\d{6,14}$/;
const newCode = () => String(randomInt(100000000)).padStart(8,'0');
const noProof = () => problem(401,'Invalid or expired code');

export function sellerVerification(sql,env,fetcher,automatic) {
  const limit = Number(env.KIOSKI_PHONE_VERIFICATION_DAILY_LIMIT);
  const accountSid = env.KIOSKI_TWILIO_ACCOUNT_SID;
  const key = env.KIOSKI_TWILIO_API_KEY;
  const secret = env.KIOSKI_TWILIO_API_SECRET;
  const twilio = /^AC[a-f0-9]{32}$/i.test(accountSid || '') && /^SK[a-f0-9]{32}$/i.test(key || '') &&
    Boolean(secret) && Number.isInteger(limit) && limit >= 1 && limit <= 100;
  const telegramBot = env.KIOSKI_TELEGRAM_BOT_USERNAME;
  const telegramSecret = env.KIOSKI_TELEGRAM_WEBHOOK_SECRET;
  const manual = env.KIOSKI_ROLES_ENABLED==='1' && Boolean(env.ROLES_ECOSYSTEM_REQUEST_PRIVATE_KEY &&
    env.ROLES_ECOSYSTEM_DECISION_PUBLIC_KEY);
  const available = {
    sms:twilio && phone.test(env.KIOSKI_SMS_FROM || ''),
    whatsapp:twilio && phone.test(env.KIOSKI_WHATSAPP_FROM || '') &&
      /^HX[a-f0-9]{32}$/i.test(env.KIOSKI_WHATSAPP_TEMPLATE || ''),
    telegram:/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(telegramBot || '') &&
      /^[A-Za-z0-9_-]{32,256}$/.test(telegramSecret || ''),
    ...Object.fromEntries(manualVerificationChannels.map(channel=>[channel,manual]))
  };

  async function sendPhone(channel,target,code) {
    await quota(sql,'seller-verification:phone-global',limit,86400);
    const fields = channel==='whatsapp' ? {
      To:'whatsapp:'+target, From:'whatsapp:'+env.KIOSKI_WHATSAPP_FROM,
      ContentSid:env.KIOSKI_WHATSAPP_TEMPLATE, ContentVariables:JSON.stringify({'1':code})
    } : {To:target,From:env.KIOSKI_SMS_FROM,Body:'Your Kioski contact verification code is '+code+'.'};
    const response = await fetcher('https://api.twilio.com/2010-04-01/Accounts/'+accountSid+'/Messages.json',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{authorization:'Basic '+Buffer.from(key+':'+secret).toString('base64'),
        'content-type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams(fields)
    });
    await response.body?.cancel();
    if (!response.ok) throw problem(503,'Could not send a code. Try again later.');
  }

  async function status(account) {
    const rows = await sql`SELECT v.channel, CASE WHEN v.verified_at IS NOT NULL THEN 'verified'
      WHEN v.channel=ANY(${manualVerificationChannels}::text[]) AND v.proof_hash IS NULL THEN 'waiting'
      WHEN v.channel='telegram' THEN 'pending' ELSE 'code' END AS status
      FROM kioski.seller_channel_verification v JOIN kioski.accounts a ON a.id=v.account_id
      WHERE a.id=${account.id} AND a.contact_options->>v.channel=v.target
        AND (v.verified_at IS NOT NULL OR (v.expires_at>now() AND v.attempts<5
          AND (v.session_hash=${hash(account.key)} OR v.channel=ANY(${manualVerificationChannels}::text[]))))`;
    return result({available,automatic,statuses:Object.fromEntries(rows.map(row=>[row.channel,row.status]))});
  }

  async function start(account,channel) {
    const [settings] = await sql`SELECT contact_options->>${channel} AS target FROM kioski.accounts
      WHERE id=${account.id} AND seller_name IS NOT NULL`;
    const target = settings?.target;
    if (!target) throw problem(409,'Save this contact option first.');
    await quota(sql,'seller-verification:'+channel+':account:'+account.id,4,3600);
    await quota(sql,'seller-verification:'+channel+':target:'+target.toLowerCase(),4,3600);
    const verificationId = randomUUID();
    const manualDelivery = manualVerificationChannels.includes(channel);
    const code = channel==='telegram' ? token() : manualDelivery ? null : newCode();
    const proof = code && (channel==='telegram' ? hash(code) : hash(verificationId+':'+code));
    const [saved] = await sql`INSERT INTO kioski.seller_channel_verification AS v
      (account_id,channel,id,target,session_hash,proof_hash,expires_at)
      SELECT id,${channel},${verificationId},${target},${hash(account.key)},${proof},
        now()+make_interval(secs=>${manualDelivery?86400:600})
      FROM kioski.accounts WHERE id=${account.id} AND contact_options->>${channel}=${target}
      ON CONFLICT (account_id,channel) DO UPDATE SET id=EXCLUDED.id,target=EXCLUDED.target,
        session_hash=EXCLUDED.session_hash,proof_hash=EXCLUDED.proof_hash,expires_at=EXCLUDED.expires_at,
        attempts=0,issued_by=NULL,verified_at=NULL
      WHERE v.target IS DISTINCT FROM EXCLUDED.target OR
        (v.verified_at IS NULL AND (NOT ${manualDelivery} OR v.expires_at<=now()))
      RETURNING id`;
    if (!saved) throw problem(409,'This contact is verified or a request is already open.');
    if (channel==='telegram') return result({status:'pending',url:'https://t.me/'+telegramBot+'?start='+code});
    if (manualDelivery) return result({status:'waiting'});
    try {
      await sendPhone(channel,target,code);
    } catch (error) {
      await sql`DELETE FROM kioski.seller_channel_verification WHERE id=${verificationId} AND verified_at IS NULL`;
      throw error;
    }
    return result({status:'code'});
  }

  async function verify(account,channel,code) {
    if (channel==='telegram' || typeof code!=='string' || !/^\d{8}$/.test(code)) throw noProof();
    const session = hash(account.key);
    const [attempt] = await sql`UPDATE kioski.seller_channel_verification v SET attempts=attempts+1
      FROM kioski.accounts a WHERE v.account_id=${account.id} AND a.id=v.account_id
        AND a.contact_options->>v.channel=v.target AND v.channel=${channel}
        AND (v.session_hash=${session} OR v.channel=ANY(${manualVerificationChannels}::text[])) AND v.verified_at IS NULL
        AND v.proof_hash IS NOT NULL AND v.expires_at>now() AND v.attempts<5
      RETURNING v.id,v.proof_hash`;
    if (!attempt || !equal(attempt.proof_hash,hash(attempt.id+':'+code))) throw noProof();
    const [verified] = await sql`UPDATE kioski.seller_channel_verification v SET verified_at=now(),proof_hash=NULL
      FROM kioski.accounts a WHERE v.id=${attempt.id} AND v.account_id=${account.id} AND a.id=v.account_id
        AND a.contact_options->>v.channel=v.target AND v.expires_at>now() AND v.verified_at IS NULL
        AND v.proof_hash=${attempt.proof_hash}
        AND EXISTS (SELECT FROM kioski.sessions WHERE hash=${session} AND account_id=v.account_id AND expires_at>now())
      RETURNING v.channel`;
    if (!verified) throw noProof();
    return result({status:'verified'});
  }

  async function seller(account,body) {
    if (!account.seller_name) throw problem(403,'Create a seller profile first');
    if (body===null) return status(account);
    const {channel,action,code} = body;
    if (!channels.includes(channel) || !['start','verify'].includes(action)) throw problem(400,'Choose a contact verification method.');
    if (!available[channel]) throw problem(503,'Contact verification is unavailable.');
    return action==='start' ? start(account,channel) : verify(account,channel,code);
  }

  async function telegram(request) {
    if (!available.telegram || !equal(request.headers.get('x-telegram-bot-api-secret-token'),telegramSecret)) {
      throw problem(403,'Webhook authentication failed.');
    }
    const {message} = await input(request);
    if (message?.chat?.type!=='private' || message.from?.is_bot!==false || message.chat.id!==message.from.id ||
        message.forward_origin || message.via_bot || typeof message.from.username!=='string') return result({ok:true});
    const match = typeof message.text==='string' && /^\/start ([a-f0-9]{64})$/.exec(message.text);
    if (!match) return result({ok:true});
    await sql`UPDATE kioski.seller_channel_verification v SET verified_at=now(),proof_hash=NULL
      FROM kioski.accounts a WHERE v.channel='telegram' AND v.proof_hash=${hash(match[1])}
        AND v.expires_at>now() AND v.verified_at IS NULL AND v.account_id=a.id
        AND a.contact_options->>v.channel=v.target AND lower(v.target)=${message.from.username.toLowerCase()}
        AND EXISTS (SELECT FROM kioski.sessions WHERE hash=v.session_hash AND account_id=v.account_id AND expires_at>now())`;
    return result({ok:true});
  }

  async function manualQueue(account,body,expiresAt,wechatOnly) {
    const methods = wechatOnly ? ['wechat'] : manualVerificationChannels;
    if (body===null) {
      const requests = await sql`SELECT v.id,v.channel,v.target FROM kioski.seller_channel_verification v
        JOIN kioski.accounts a ON a.id=v.account_id WHERE v.channel=ANY(${methods}::text[])
          AND v.account_id<>${account.id} AND v.verified_at IS NULL AND v.proof_hash IS NULL
          AND v.expires_at>now() AND a.contact_options->>v.channel=v.target
        ORDER BY v.expires_at LIMIT 24`;
      return result({requests:wechatOnly ? requests.map(({id,target})=>({id,target})) : requests});
    }
    const request = id(body.id);
    const code = newCode();
    const [issued] = await sql`UPDATE kioski.seller_channel_verification v SET proof_hash=${hash(request+':'+code)},
      issued_by=${account.id},expires_at=now()+interval '30 minutes'
      FROM kioski.accounts a WHERE v.id=${request} AND v.channel=ANY(${methods}::text[]) AND v.account_id=a.id
        AND v.account_id<>${account.id} AND v.verified_at IS NULL AND v.proof_hash IS NULL
        AND v.expires_at>now() AND a.contact_options->>v.channel=v.target
        AND clock_timestamp()<to_timestamp(${expiresAt / 1000}) RETURNING v.channel,v.target`;
    if (!issued) throw problem(409,'Verification request is unavailable.');
    return result(wechatOnly ? {target:issued.target,code} : {...issued,code});
  }

  return {available,seller,telegram,manualQueue};
}
