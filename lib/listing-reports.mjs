import {quota} from './accounts.mjs';
import {cursor, field, id, page} from './catalog.mjs';
import {problem, result} from './http.mjs';

export async function flagListing(sql, account, body) {
  const listing = id(body.id);
  const reason = field(body.reason, 500);
  await quota(sql, 'listing:flag:' + account.id, 5, 86400);
  const [saved] = await sql`WITH eligible AS MATERIALIZED (
    SELECT l.id FROM kioski.listings l
    WHERE l.id=${listing} AND l.status='active' AND NOT l.moderated
    FOR UPDATE
  ), reported AS (
    INSERT INTO kioski.listing_reports (listing_id,reporter_id,reason)
    SELECT id,${account.id},${reason} FROM eligible
    ON CONFLICT (listing_id,reporter_id) DO NOTHING
    RETURNING id,listing_id
  )
  UPDATE kioski.listings l SET moderated=true,pending_flag=reported.id,version=l.version+1
  FROM reported WHERE l.id=reported.listing_id RETURNING l.id`;
  if (!saved) throw problem(409, 'This listing was already flagged or is unavailable.');
  return result({flagged:true}, 201);
}

export async function listingReports(sql, account, query, body, expiresAt) {
  if (body === null) {
    const before = cursor(query.get('before'), 'uuid');
    const rows = await sql`SELECT r.id,r.reason,r.created_at,l.title,l.description,l.price::text,l.currency,l.photos,l.version
      FROM kioski.listing_reports r JOIN kioski.listings l ON l.id=r.listing_id AND l.pending_flag=r.id
      WHERE r.reviewed_at IS NULL AND (${before}::uuid IS NULL OR r.id<${before})
        AND clock_timestamp()<to_timestamp(${expiresAt/1000})
      ORDER BY r.id DESC LIMIT 25`;
    return result(page(rows, 'id'));
  }
  const report = id(body.id);
  const reason = field(body.reason, 500);
  if (typeof body.hidden !== 'boolean' || !Number.isSafeInteger(body.version) || body.version < 1) {
    throw problem(400, 'Choose a visibility action.');
  }
  const [saved] = await sql`WITH changed AS (
    UPDATE kioski.listings l SET moderated=${body.hidden},pending_flag=NULL,version=l.version+1
    WHERE l.id=(SELECT listing_id FROM kioski.listing_reports WHERE id=${report} AND reviewed_at IS NULL)
      AND l.pending_flag=${report} AND l.version=${body.version}
      AND clock_timestamp()<to_timestamp(${expiresAt/1000})
    RETURNING l.id
  ), reviewed AS (
    UPDATE kioski.listing_reports r SET reviewed_at=now() FROM changed
    WHERE r.id=${report} AND r.listing_id=changed.id RETURNING r.listing_id
  )
  INSERT INTO kioski.moderation_audit (actor_id,listing_id,hidden,reason)
  SELECT ${account.id},listing_id,${body.hidden},${reason} FROM reviewed RETURNING listing_id`;
  if (!saved) throw problem(409, 'Listing changed or is unavailable. Refresh and try again.');
  return result({reviewed:true});
}
