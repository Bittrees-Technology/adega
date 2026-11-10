import {cursor, field, id, page} from './catalog.mjs';
import {quota} from './accounts.mjs';
import {problem, result} from './http.mjs';

export async function contact(sql, route, account, body, query) {
  if (route === 'inbox') {
    const before = cursor(query.get('before'), 'uuid');
    const rows = await sql`SELECT t.id,t.listing_id,l.title,t.buyer_id=${account.id} AS buying
      FROM kioski.threads t JOIN kioski.listings l ON l.id=t.listing_id
      WHERE (t.buyer_id=${account.id} OR t.seller_id=${account.id})
      AND (${before}::uuid IS NULL OR t.id<${before}) ORDER BY t.id DESC LIMIT 25`;
    return result(page(rows, 'id'));
  }
  if (route === 'thread') {
    const thread = id(query.get('id'));
    const before = cursor(query.get('before'));
    const [row] = await sql`SELECT t.id,l.title,t.buyer_id=${account.id} AS buying
      FROM kioski.threads t JOIN kioski.listings l ON l.id=t.listing_id
      WHERE t.id=${thread} AND (t.buyer_id=${account.id} OR t.seller_id=${account.id})`;
    if (!row) throw problem(404, 'Conversation unavailable');
    const messages = await sql`SELECT m.id,m.body,m.created_at,m.sequence::text,m.author_id=${account.id} AS mine
      FROM kioski.messages m JOIN kioski.threads t ON t.id=m.thread_id
      WHERE t.id=${thread} AND (t.buyer_id=${account.id} OR t.seller_id=${account.id})
      AND (${before}::bigint IS NULL OR m.sequence<${before}::bigint) ORDER BY m.sequence DESC LIMIT 25`;
    return result({...row, ...page(messages, 'sequence')});
  }
  const message = field(body.message, 2000);
  const messageId = id(body.messageId);
  if (route === 'contact') {
    const listing = id(body.listing);
    await quota(sql, 'contact:' + account.id, 15, 3600);
    const [row] = await sql`WITH available AS (
      SELECT id,seller_id FROM kioski.listings WHERE id=${listing} AND seller_id<>${account.id}
        AND status='active' AND NOT moderated FOR SHARE
    ), thread AS (
      INSERT INTO kioski.threads (listing_id,buyer_id,seller_id)
      SELECT id,${account.id},seller_id FROM available
      ON CONFLICT (listing_id,buyer_id) DO UPDATE SET buyer_id=EXCLUDED.buyer_id RETURNING id
    ), sent AS (
      INSERT INTO kioski.messages (id,thread_id,author_id,body) SELECT ${messageId},id,${account.id},${message} FROM thread
      ON CONFLICT (author_id,id) DO UPDATE SET body=EXCLUDED.body
      WHERE kioski.messages.author_id=EXCLUDED.author_id AND kioski.messages.thread_id=EXCLUDED.thread_id
        AND kioski.messages.body=EXCLUDED.body RETURNING thread_id
    ) SELECT thread_id FROM sent`;
    if (!row) throw problem(404, 'Listing unavailable for contact');
    return result(row, 201);
  }
  const thread = id(body.thread);
  await quota(sql, 'reply:' + account.id, 40, 600);
  const [row] = await sql`INSERT INTO kioski.messages (id,thread_id,author_id,body)
    SELECT ${messageId},id,${account.id},${message} FROM kioski.threads
    WHERE id=${thread} AND (buyer_id=${account.id} OR seller_id=${account.id})
    ON CONFLICT (author_id,id) DO UPDATE SET body=EXCLUDED.body
    WHERE kioski.messages.author_id=EXCLUDED.author_id AND kioski.messages.thread_id=EXCLUDED.thread_id
      AND kioski.messages.body=EXCLUDED.body RETURNING thread_id`;
  if (!row) throw problem(404, 'Conversation unavailable');
  return result(row, 201);
}
