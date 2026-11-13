import {quota} from './accounts.mjs';
import {id} from './catalog.mjs';
import {problem, result} from './http.mjs';

export async function rating(sql, account, query, body) {
  const type = body?.type ?? query.get('type');
  if (!['listing', 'vendor'].includes(type)) throw problem(400, 'Choose a rating target.');
  const target = id(body?.id ?? query.get('id'));
  const listing = type === 'listing' ? target : null;
  const vendor = type === 'vendor' ? target : null;
  const [owner] = await sql`SELECT id FROM kioski.accounts WHERE vendor_id=${vendor}
      AND seller_name IS NOT NULL
    UNION ALL
    SELECT seller_id FROM kioski.listings WHERE id=${listing} AND status='active' AND NOT moderated`;
  if (!owner) throw problem(404, 'Rating target unavailable.');
  if (owner.id === account.id) {
    if (body) throw problem(403, 'You can only rate other sellers and their listings.');
    return result({canRate:false, score:null});
  }
  if (body === null) {
    const [saved] = await sql`SELECT score FROM kioski.ratings WHERE seller_id=${owner.id}
      AND listing_id IS NOT DISTINCT FROM ${listing}::uuid AND rater_id=${account.id}`;
    return result({canRate:true, score:saved?.score ?? null});
  }
  if (!Number.isInteger(body.score) || body.score < 1 || body.score > 5) {
    throw problem(400, 'Choose a rating from 1 to 5.');
  }
  await quota(sql, 'ratings:'+account.id, 30, 86400);
  const [saved] = await sql`WITH eligible AS MATERIALIZED (
    SELECT id AS seller_id,NULL::uuid AS listing_id FROM kioski.accounts WHERE id=${owner.id} AND vendor_id=${vendor}
      AND seller_name IS NOT NULL FOR SHARE
  ), visible_listing AS MATERIALIZED (
    SELECT seller_id,id AS listing_id FROM kioski.listings WHERE id=${listing} AND seller_id=${owner.id}
      AND status='active' AND NOT moderated FOR SHARE
  )
  INSERT INTO kioski.ratings (seller_id,listing_id,rater_id,score)
  SELECT seller_id,listing_id,${account.id},${body.score}
  FROM (SELECT * FROM eligible UNION ALL SELECT * FROM visible_listing) target
  ON CONFLICT (seller_id,listing_id,rater_id) DO UPDATE SET score=EXCLUDED.score
  RETURNING score`;
  if (!saved) throw problem(404, 'Rating target unavailable.');
  return result(saved);
}
