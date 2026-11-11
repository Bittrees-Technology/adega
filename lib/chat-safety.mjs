import {quota} from './accounts.mjs';
import {cursor,field,id,page} from './catalog.mjs';
import {problem,result} from './http.mjs';
import {hash} from './security.mjs';

export async function sellerChatAction(sql,route,account,body) {
  const thread = id(body.thread);
  if (route==='chat-block') {
    if (typeof body.blocked!=='boolean') throw problem(400,'Choose a block action.');
    await quota(sql,'chat:block:'+account.id,30,3600);
    const [saved] = await sql`INSERT INTO kioski.chat_relationships AS r (seller_id,buyer_id,blocked)
      SELECT seller_id,buyer_id,${body.blocked} FROM kioski.threads WHERE id=${thread} AND seller_id=${account.id}
      ON CONFLICT (seller_id,buyer_id) DO UPDATE SET blocked=EXCLUDED.blocked RETURNING blocked`;
    if (!saved) throw problem(404,'Conversation unavailable');
    return result(saved);
  }
  const reason = field(body.reason,500);
  const message = id(body.message);
  await quota(sql,'chat:report:'+account.id,10,86400);
  const [saved] = await sql`WITH eligible AS (
    SELECT t.id,m.body FROM kioski.threads t JOIN kioski.messages m
      ON m.thread_id=t.id AND m.author_id=t.buyer_id
    WHERE t.id=${thread} AND t.seller_id=${account.id} AND m.id=${message}
  ) INSERT INTO kioski.chat_reports (thread_id,reason,message_excerpt) SELECT id,${reason},body FROM eligible
    ON CONFLICT (thread_id) DO NOTHING RETURNING id`;
  if (!saved) {
    const [existing] = await sql`SELECT r.id FROM kioski.chat_reports r JOIN kioski.threads t ON t.id=r.thread_id
      JOIN kioski.messages m ON m.thread_id=t.id AND m.author_id=t.buyer_id
      WHERE t.id=${thread} AND t.seller_id=${account.id} AND m.id=${message}`;
    if (!existing) throw problem(404,'Conversation unavailable');
  }
  return result({reported:true});
}

export async function moderationReports(sql,route,account,query,body,expiresAt) {
  if (route==='spam-reports') {
    const before = cursor(query.get('before'),'uuid');
    const rows = await sql`SELECT r.id,r.reason,r.message_excerpt,r.created_at,l.title,t.buyer_id
      FROM kioski.chat_reports r JOIN kioski.threads t ON t.id=r.thread_id
      JOIN kioski.listings l ON l.id=t.listing_id
      WHERE r.reviewed_at IS NULL AND (${before}::uuid IS NULL OR r.id<${before})
        AND clock_timestamp()<to_timestamp(${expiresAt/1000})
      ORDER BY r.id DESC LIMIT 25`;
    return result(page(rows.map(({buyer_id,...row})=>({...row,account_reference:hash('kioski:spam:'+buyer_id).slice(0,16)})),'id'));
  }
  const report = id(body.id);
  const [saved] = await sql`UPDATE kioski.chat_reports SET reviewed_at=now(),reviewer_id=${account.id}
    WHERE id=${report} AND reviewed_at IS NULL AND clock_timestamp()<to_timestamp(${expiresAt/1000})
    RETURNING id`;
  if (!saved) throw problem(409,'Report already reviewed or unavailable.');
  return result({reviewed:true});
}

export async function forwardSettings(sql,account,body,available) {
  const emailSignIn = account.identity.includes('@');
  let row;
  if (body===null) {
    [row] = await sql`SELECT chat_forward,forward_email FROM kioski.accounts WHERE id=${account.id}`;
  } else {
    const removeEmail = body.removeEmail===true && !emailSignIn;
    if (!removeEmail && typeof body.enabled!=='boolean') throw problem(400,'Choose a forwarding preference.');
    if (body.enabled && !available) throw problem(403,'Email forwarding is unavailable.');
    await quota(sql,'chat:forward-setting:'+account.id,20,3600);
    if (removeEmail) {
      [row] = await sql`WITH cancelled AS (
        DELETE FROM kioski.contact_email_challenges WHERE account_id=${account.id} AND purpose='forwarding'
      ) UPDATE kioski.accounts SET forward_email=NULL,chat_forward=false WHERE id=${account.id}
        RETURNING chat_forward,forward_email`;
    } else {
      [row] = await sql`UPDATE kioski.accounts SET chat_forward=${body.enabled} WHERE id=${account.id}
        AND (NOT ${body.enabled} OR forward_email IS NOT NULL OR ${emailSignIn})
        RETURNING chat_forward,forward_email`;
      if (!row) throw problem(403,'Verify an email address to enable forwarding.');
    }
  }
  return result({eligible:available && (emailSignIn || Boolean(row.forward_email)),enabled:row.chat_forward,
    ...(!emailSignIn && {canVerifyEmail:available,email:row.forward_email})});
}

export function createChatForwarder(sql,origin,env,fetcher,emailEnabled) {
  const key = env.KIOSKI_EMAIL_API_KEY || env.RESEND_API_KEY;
  const maximum = Math.min(10,Math.floor(Number(env.KIOSKI_EMAIL_DAILY_LIMIT)/3));
  if (!emailEnabled || maximum<1) return null;
  return async ({thread,author,messageId,message}) => {
    const [delivery] = await sql`WITH recipient AS (
      SELECT a.id,COALESCE(a.forward_email,a.identity) AS email FROM kioski.threads t JOIN kioski.accounts a
      ON a.id=CASE WHEN t.buyer_id=${author} THEN t.seller_id ELSE t.buyer_id END
      WHERE t.id=${thread} AND (${author}=t.buyer_id OR ${author}=t.seller_id)
        AND a.chat_forward AND (a.forward_email IS NOT NULL OR strpos(a.identity,'@')>0)
        AND NOT EXISTS (SELECT FROM kioski.chat_relationships r
          WHERE r.seller_id=t.seller_id AND r.buyer_id=t.buyer_id AND r.blocked)
    ), claimed AS (
      INSERT INTO kioski.chat_forwards (author_id,message_id) SELECT ${author},${messageId} FROM recipient
      ON CONFLICT DO NOTHING RETURNING message_id
    ) SELECT recipient.* FROM recipient CROSS JOIN claimed`;
    if (!delivery) return;
    await quota(sql,'chat:forward-recipient:'+delivery.id,5,86400);
    await quota(sql,'chat:forward-global',maximum,86400);
    await quota(sql,'email:global',Number(env.KIOSKI_EMAIL_DAILY_LIMIT),86400);
    const response = await fetcher('https://api.resend.com/emails',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(3500),
      headers:{'content-type':'application/json',authorization:'Bearer '+key,'idempotency-key':'kioski-chat/'+author+'/'+messageId},
      body:JSON.stringify({from:env.KIOSKI_EMAIL_FROM,to:delivery.email,subject:'New Kioski Chat message',
        text:'A new message was sent to you on Kioski.\n\n'+message+'\n\nReply in Kioski: '+origin+'/?thread='+thread})
    });
    await response.body?.cancel();
  };
}
