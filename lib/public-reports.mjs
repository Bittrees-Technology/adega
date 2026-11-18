import {quota} from './accounts.mjs';
import {cursor,field,id,page} from './catalog.mjs';
import {problem,result} from './http.mjs';
import {reportTarget} from '../shared/report-routes.mjs';

export async function submitPublicReport(sql, request, body, origin) {
  const target = reportTarget(body.url, origin);
  if (!target) throw problem(400, 'Enter a Kioski listing or seller profile link.');
  const reason = field(body.reason, 500);
  const ip = request.headers.get('x-vercel-forwarded-for')?.slice(0, 80) || 'shared';
  await quota(sql, 'public-report:ip:' + ip, 5, 86400);
  await quota(sql, 'public-report:global', 240, 86400);
  const [row] = await sql`WITH target AS MATERIALIZED (
    SELECT l.id FROM kioski.listings l JOIN kioski.markets m ON m.id=l.market_id
      WHERE ${target.kind}='listing' AND l.id=${target.id} AND m.approved AND l.status='active' AND NOT l.moderated
    UNION ALL
    SELECT a.vendor_id AS id FROM kioski.accounts a
      WHERE ${target.kind}='vendor' AND a.vendor_id=${target.id} AND a.seller_name IS NOT NULL
  ), created AS (
    INSERT INTO kioski.public_reports(target_kind,target_id,reason)
      SELECT ${target.kind},id,${reason} FROM target ON CONFLICT DO NOTHING
  ) SELECT EXISTS(SELECT FROM target) AS accepted`;
  if (!row.accepted) throw problem(404, 'Listing or seller profile unavailable.');
  return result({reported:true}, 201);
}

export async function reviewPublicReports(sql, account, query, body, expiresAt) {
  if (body === null) {
    const before = cursor(query.get('before'), 'uuid');
    const rows = await sql`SELECT r.id,r.target_kind,r.target_id,r.reason,r.created_at,
      COALESCE(l.title,a.seller_name) AS title,
      l.status='active' AND NOT l.moderated AND l.pending_flag IS NULL AS can_hide
      FROM kioski.public_reports r
      LEFT JOIN kioski.listings l ON r.target_kind='listing' AND l.id=r.target_id
      LEFT JOIN kioski.accounts a ON r.target_kind='vendor' AND a.vendor_id=r.target_id
      WHERE r.reviewed_at IS NULL AND (${before}::uuid IS NULL OR r.id<${before})
        AND clock_timestamp()<to_timestamp(${expiresAt/1000})
      ORDER BY r.id DESC LIMIT 25`;
    return result(page(rows, 'id'));
  }

  const report = id(body.id);
  const reason = field(body.reason, 500);
  const {outcome} = body;
  if (!['reviewed','hide'].includes(outcome)) throw problem(400, 'Choose a report decision.');
  const [row] = await sql`WITH pending AS MATERIALIZED (
    SELECT id,target_kind,target_id FROM kioski.public_reports
    WHERE id=${report} AND reviewed_at IS NULL AND clock_timestamp()<to_timestamp(${expiresAt/1000})
    FOR UPDATE
  ), hidden AS (
    UPDATE kioski.listings l SET moderated=true,version=version+1 FROM pending p
    WHERE ${outcome}='hide' AND p.target_kind='listing' AND l.id=p.target_id
      AND l.status='active' AND NOT l.moderated AND l.pending_flag IS NULL
      AND clock_timestamp()<to_timestamp(${expiresAt/1000})
    RETURNING l.id
  ), audited AS (
    INSERT INTO kioski.moderation_audit(actor_id,listing_id,hidden,reason)
      SELECT ${account.id},id,true,${reason} FROM hidden
  ) UPDATE kioski.public_reports r SET reviewed_at=now(),reviewed_by=${account.id},review_reason=${reason},outcome=${outcome}
    FROM pending p WHERE r.id=p.id AND (EXISTS(SELECT FROM hidden)
      OR (${outcome}='reviewed' AND clock_timestamp()<to_timestamp(${expiresAt/1000})))
    RETURNING r.id`;
  if (!row) throw problem(409, 'Report or listing changed. Refresh and try again.');
  return result({reviewed:true});
}
