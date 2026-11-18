import {quota} from './accounts.mjs';
import {field, id} from './catalog.mjs';
import {input, problem, result} from './http.mjs';
import {hash, token} from './security.mjs';
import {agentDurations, agentScopes, defaultAgentDuration} from '../shared/agent-access.mjs';

export async function agentAccess(sql, request, account) {
  if (request.method === 'GET') {
    const grants = await sql`SELECT id,label,scopes,NULLIF(expires_at,'infinity'::timestamptz) AS expires_at
      FROM kioski.agent_grants
      WHERE account_id=${account.id} AND expires_at>now() ORDER BY expires_at DESC,id`;
    return result({grants});
  }
  const body = await input(request);
  if (body.action === 'revoke') {
    const [previous] = await sql`DELETE FROM kioski.agent_grants
      WHERE id=${id(body.id)} AND account_id=${account.id} RETURNING id`;
    if (!previous) throw problem(404, 'Connection unavailable.');
    return result(previous);
  }
  if (body.action !== 'create' || !Array.isArray(body.scopes) || !body.scopes.length ||
      body.scopes.length > 3 || !body.scopes.every(scope => typeof scope === 'string' && Object.hasOwn(agentScopes, scope)) ||
      new Set(body.scopes).size !== body.scopes.length) throw problem(400, 'Choose the permissions to grant.');
  if (body.scopes.includes('listings.manage') && !account.seller_name) throw problem(403, 'Create a seller profile first');
  const duration = body.duration === undefined ? defaultAgentDuration : body.duration;
  if (typeof duration !== 'string' || !Object.hasOwn(agentDurations,duration)) {
    throw problem(400, 'Choose a connection duration.');
  }
  const label = field(body.label, 80);
  await quota(sql, 'agent:create:' + account.id, 5, 86400);
  const secret = 'kioski_' + token();
  const [grant] = await sql`INSERT INTO kioski.agent_grants (account_id,credential_hash,label,scopes,expires_at)
    VALUES (${account.id},${hash(secret)},${label},${body.scopes}::text[],
      CASE WHEN ${duration === 'until-revoked'} THEN 'infinity'::timestamptz ELSE now()+interval '7 days' END)
    RETURNING id,label,scopes,NULLIF(expires_at,'infinity'::timestamptz) AS expires_at`;
  return result({grant,token:secret}, 201);
}

export async function authorizeAgent(sql, request) {
  const secret = /^Bearer (kioski_[a-f0-9]{64})$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!secret) return null;
  const [grant] = await sql`SELECT g.id AS grant_id,g.scopes,a.id,a.seller_name
    FROM kioski.agent_grants g JOIN kioski.accounts a ON a.id=g.account_id
    WHERE g.credential_hash=${hash(secret)} AND g.expires_at>now()`;
  return grant ?? null;
}
