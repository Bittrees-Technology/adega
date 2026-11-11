import {createHmac,randomUUID} from 'node:crypto';
import {pkce,random} from '../shared/sso/client.mjs';
import {socialProfileLink} from '../shared/social-profiles.mjs';
import {quota} from './accounts.mjs';
import {problem,result} from './http.mjs';
import {hash,token} from './security.mjs';

export function socialOAuth(sql,origin,env,fetcher) {
  const version = env.KIOSKI_META_GRAPH_VERSION;
  const metaVersion = /^v[1-9][0-9]*\.0$/.test(version || '');
  const xLimit = Number(env.KIOSKI_X_PROFILE_VERIFY_DAILY_LIMIT);
  const providers = {
    facebook:{id:env.KIOSKI_FACEBOOK_APP_ID,secret:env.KIOSKI_FACEBOOK_APP_SECRET,
      enabled:metaVersion,authorize:'https://www.facebook.com/'+version+'/dialog/oauth',
      scopes:'pages_show_list,pages_read_engagement'},
    instagram:{id:env.KIOSKI_INSTAGRAM_APP_ID,secret:env.KIOSKI_INSTAGRAM_APP_SECRET,
      enabled:metaVersion,authorize:'https://www.instagram.com/oauth/authorize',
      scopes:'instagram_business_basic'},
    twitter:{id:env.KIOSKI_X_CLIENT_ID,secret:env.KIOSKI_X_CLIENT_SECRET,
      enabled:Number.isInteger(xLimit) && xLimit>=1 && xLimit<=100,
      authorize:'https://x.com/i/oauth2/authorize',scopes:'tweet.read users.read'}
  };
  const available = Object.fromEntries(Object.entries(providers)
    .map(([channel,p])=>[channel,Boolean(p.id&&p.secret&&p.enabled)]));
  const callback = channel => origin+'/api/social-verification/'+channel+'/callback';
  const back = status => new Response(null,{status:303,headers:{
    Location:origin+'/?seller=profile'+(status?'&contactStatus='+status:''),
    'Cache-Control':'no-store'
  }});

  async function json(url,options) {
    const response = await fetcher(url,{...options,redirect:'error'});
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error('Provider rejected request');
    }
    return response.json();
  }

  async function accessToken(channel,code,verifier,signal) {
    const {id,secret} = providers[channel];
    const params = {client_id:id,redirect_uri:callback(channel),code};
    if (channel==='facebook') {
      const url = new URL('https://graph.facebook.com/'+version+'/oauth/access_token');
      url.search = new URLSearchParams({...params,client_secret:secret});
      return (await json(url.href,{signal})).access_token;
    }
    if (channel==='instagram') {
      const body = new FormData();
      for (const [key,value] of Object.entries({...params,client_secret:secret,grant_type:'authorization_code'})) {
        body.set(key,value);
      }
      const exchange = await json('https://api.instagram.com/oauth/access_token',{method:'POST',body,signal});
      return exchange.access_token || exchange.data?.[0]?.access_token;
    }
    const body = new URLSearchParams({...params,grant_type:'authorization_code',code_verifier:verifier});
    const authorization = 'Basic '+Buffer.from(id+':'+secret).toString('base64');
    return (await json('https://api.x.com/2/oauth2/token',{method:'POST',headers:{authorization},body,signal})).access_token;
  }

  async function matches(channel,access,target,signal) {
    const headers = {authorization:'Bearer '+access};
    if (channel==='twitter') {
      await quota(sql,'social-verification:x-lookup',xLimit,86400);
      const profile = await json('https://api.x.com/2/users/me',{headers,signal});
      return Boolean(profile.data?.id) && socialProfileLink(channel,profile.data.username)===target;
    }
    if (channel==='instagram') {
      const profile = await json('https://graph.instagram.com/'+version+'/me?fields=user_id,username',{headers,signal});
      return Boolean(profile.user_id || profile.id) && socialProfileLink(channel,profile.username)===target;
    }
    const url = new URL('https://graph.facebook.com/'+version+'/me/accounts');
    url.search = new URLSearchParams({fields:'id,link,username,tasks',limit:'100',
      appsecret_proof:createHmac('sha256',providers.facebook.secret).update(access).digest('hex')});
    for (let index=0;index<5;index++) {
      const pages = await json(url.href,{headers,signal});
      if (pages.data?.some(page=>Array.isArray(page.tasks) &&
          (page.tasks.includes('MANAGE') || page.tasks.includes('PROFILE_PLUS_FULL_CONTROL')) &&
          [socialProfileLink('facebook',page.link),socialProfileLink('facebook',page.username),
            typeof page.id==='string' && /^\d{1,24}$/.test(page.id) &&
              'https://www.facebook.com/profile.php?id='+page.id].includes(target))) return true;
      const after = pages.paging?.next && pages.paging?.cursors?.after;
      if (typeof after!=='string' || !after || after.length>1024 || url.searchParams.get('after')===after) break;
      url.searchParams.set('after',after);
    }
    return false;
  }

  async function start(account,body) {
    if (!account.seller_name) throw problem(403,'Create a seller profile first');
    const {channel} = body;
    if (typeof channel!=='string' || !Object.hasOwn(available,channel) || !available[channel]) {
      throw problem(503,'Automatic verification is unavailable.');
    }
    await quota(sql,'social-verification:start:'+account.id+':'+channel,6,3600);
    const state = token();
    const verifier = random();
    const [saved] = await sql`INSERT INTO kioski.seller_social_authorizations
      (account_id,channel,target,session_hash,state_hash,verifier,expires_at)
      SELECT id,${channel},contact_options->>${channel},${hash(account.key)},${hash(state)},${verifier},
        now()+interval '10 minutes'
      FROM kioski.accounts WHERE id=${account.id} AND contact_options->>${channel} IS NOT NULL
      ON CONFLICT (account_id,channel) DO UPDATE SET target=EXCLUDED.target,session_hash=EXCLUDED.session_hash,
        state_hash=EXCLUDED.state_hash,verifier=EXCLUDED.verifier,expires_at=EXCLUDED.expires_at RETURNING account_id`;
    if (!saved) throw problem(409,'Save this contact option first.');
    const provider = providers[channel];
    const authorize = new URL(provider.authorize);
    authorize.search = new URLSearchParams({client_id:provider.id,redirect_uri:callback(channel),state,
      scope:provider.scopes,response_type:'code',
      ...(channel==='twitter' && {code_challenge:pkce(verifier),code_challenge_method:'S256'})});
    return result({url:authorize.href});
  }

  async function finish(account,channel,query) {
    if (!account?.seller_name || !Object.hasOwn(available,channel) || !available[channel]) return back('unavailable');
    const state = query.get('state');
    if (query.getAll('state').length!==1 || !/^[a-f0-9]{64}$/.test(state || '')) return back('expired');
    const session = hash(account.key);
    const [proof] = await sql`DELETE FROM kioski.seller_social_authorizations
      WHERE account_id=${account.id} AND channel=${channel} AND session_hash=${session}
        AND state_hash=${hash(state)} AND expires_at>now() RETURNING target,verifier,expires_at`;
    if (!proof) return back('expired');
    if (query.has('error')) return back('cancelled');
    const code = query.get('code');
    if (!code || code.length>4096 || query.getAll('code').length!==1) return back('expired');
    try {
      const signal = AbortSignal.timeout(12000);
      const access = await accessToken(channel,code,proof.verifier,signal);
      if (typeof access!=='string' || !access || access.length>4096) return back('unavailable');
      if (!await matches(channel,access,proof.target,signal)) return back('mismatch');
    } catch {
      return back('unavailable');
    }
    const [verified] = await sql`INSERT INTO kioski.seller_channel_verification
      (account_id,channel,id,target,session_hash,expires_at,verified_at)
      SELECT a.id,${channel},${randomUUID()},${proof.target},${session},now(),now()
      FROM kioski.accounts a JOIN kioski.sessions s ON s.account_id=a.id
      WHERE a.id=${account.id} AND a.seller_name IS NOT NULL AND a.contact_options->>${channel}=${proof.target}
        AND s.hash=${session} AND s.expires_at>now() AND ${proof.expires_at}::timestamptz>now()
      ON CONFLICT (account_id,channel) DO UPDATE SET id=EXCLUDED.id,target=EXCLUDED.target,
        session_hash=EXCLUDED.session_hash,expires_at=EXCLUDED.expires_at,verified_at=EXCLUDED.verified_at,
        attempts=0,proof_hash=NULL,issued_by=NULL
      RETURNING channel`;
    return back(verified ? '' : 'mismatch');
  }

  return {available,start,finish};
}
