import {cursor, field, id, page} from './catalog.mjs';
import {quota} from './accounts.mjs';
import {problem, result} from './http.mjs';

export async function contact(sql, route, account, body, query, forward) {
  if (route === 'inbox') {
    const before = cursor(query.get('before'), 'uuid');
    const folder = query.get('folder') ?? 'inbox';
    if (folder !== 'inbox' && folder !== 'archived') throw problem(400,'Choose a chat folder.');
    const rows = await sql`SELECT t.id,t.listing_id,l.title,t.buyer_id=${account.id} AS buying
      FROM kioski.threads t JOIN kioski.listings l ON l.id=t.listing_id
      LEFT JOIN kioski.chat_inbox_state s ON s.thread_id=t.id AND s.account_id=${account.id}
      WHERE (t.buyer_id=${account.id} OR t.seller_id=${account.id})
      AND coalesce(s.archived,false)=${folder === 'archived'}
      AND (s.hidden_through IS NULL OR EXISTS (SELECT FROM kioski.messages m
        WHERE m.thread_id=t.id AND m.sequence>s.hidden_through))
      AND (${before}::uuid IS NULL OR t.id<${before}) ORDER BY t.id DESC LIMIT 25`;
    return result(page(rows, 'id'));
  }
  if (route === 'thread') {
    const thread = id(query.get('id'));
    const before = cursor(query.get('before'));
    const [row] = await sql`SELECT t.id,l.title,t.buyer_id=${account.id} AS buying,
      coalesce(r.blocked,false) AS blocked, coalesce(s.archived,false) AS archived,
      (SELECT max(m.sequence)::text FROM kioski.messages m WHERE m.thread_id=t.id) AS latest_sequence,
      (t.seller_id=${account.id} AND EXISTS (SELECT FROM kioski.chat_reports s WHERE s.thread_id=t.id)) AS reported
      FROM kioski.threads t JOIN kioski.listings l ON l.id=t.listing_id
      LEFT JOIN kioski.chat_relationships r ON r.seller_id=t.seller_id AND r.buyer_id=t.buyer_id
      LEFT JOIN kioski.chat_inbox_state s ON s.thread_id=t.id AND s.account_id=${account.id}
      WHERE t.id=${thread} AND (t.buyer_id=${account.id} OR t.seller_id=${account.id})
      AND (s.hidden_through IS NULL OR EXISTS (SELECT FROM kioski.messages m
        WHERE m.thread_id=t.id AND m.sequence>s.hidden_through))`;
    if (!row) throw problem(404, 'Conversation unavailable');
    const messages = await sql`SELECT m.id,m.body,m.created_at,m.sequence::text,m.author_id=${account.id} AS mine
      FROM kioski.messages m JOIN kioski.threads t ON t.id=m.thread_id
      LEFT JOIN kioski.chat_inbox_state s ON s.thread_id=t.id AND s.account_id=${account.id}
      WHERE t.id=${thread} AND (t.buyer_id=${account.id} OR t.seller_id=${account.id})
      AND (s.hidden_through IS NULL OR m.sequence>s.hidden_through)
      AND (${before}::bigint IS NULL OR m.sequence<${before}::bigint) ORDER BY m.sequence DESC LIMIT 25`;
    return result({...row, ...page(messages, 'sequence')});
  }
  if (route === 'chat-folder') {
    const thread = id(body.thread);
    const {action} = body;
    if (!['archive','restore','delete'].includes(action)) throw problem(400,'Choose a chat action.');
    if (action === 'delete' && body.through === undefined) throw problem(400,'Invalid page cursor');
    const through = action === 'delete' ? cursor(body.through) : null;
    await quota(sql,'chat:folder:'+account.id,60,600);
    // Use the boundary from the thread response so a retry preserves newer replies and later archive actions.
    const [state] = await sql`INSERT INTO kioski.chat_inbox_state AS state (account_id,thread_id,archived,hidden_through)
      SELECT ${account.id},t.id,${action === 'archive'},CASE WHEN ${action === 'delete'} THEN least(
        coalesce(${through}::bigint,0),(SELECT coalesce(max(m.sequence),0) FROM kioski.messages m WHERE m.thread_id=t.id)) END
      FROM kioski.threads t WHERE t.id=${thread} AND (t.buyer_id=${account.id} OR t.seller_id=${account.id})
      ON CONFLICT (account_id,thread_id) DO UPDATE SET
        archived=CASE WHEN EXCLUDED.hidden_through<=state.hidden_through THEN state.archived ELSE EXCLUDED.archived END,
        hidden_through=greatest(state.hidden_through,EXCLUDED.hidden_through)
      RETURNING thread_id,archived`;
    if (!state) throw problem(404,'Conversation unavailable');
    return result(state);
  }
  const message = field(body.message, 2000);
  const messageId = id(body.messageId);
  if (route === 'contact') {
    const listing = id(body.listing);
    await quota(sql, 'contact:' + account.id, 15, 3600);
    const [row] = await sql`WITH available AS (
      SELECT id,seller_id FROM kioski.listings WHERE id=${listing} AND seller_id<>${account.id}
        AND status='active' AND NOT moderated FOR SHARE
    ), permit AS (
      INSERT INTO kioski.chat_relationships AS r (seller_id,buyer_id)
      SELECT seller_id,${account.id} FROM available
      ON CONFLICT (seller_id,buyer_id) DO UPDATE SET blocked=r.blocked WHERE NOT r.blocked RETURNING seller_id
    ), thread AS (
      INSERT INTO kioski.threads (listing_id,buyer_id,seller_id)
      SELECT id,${account.id},seller_id FROM available JOIN permit USING (seller_id)
      ON CONFLICT (listing_id,buyer_id) DO UPDATE SET buyer_id=EXCLUDED.buyer_id RETURNING id
    ), sent AS (
      INSERT INTO kioski.messages (id,thread_id,author_id,body) SELECT ${messageId},id,${account.id},${message} FROM thread
      ON CONFLICT (author_id,id) DO UPDATE SET body=EXCLUDED.body
      WHERE kioski.messages.author_id=EXCLUDED.author_id AND kioski.messages.thread_id=EXCLUDED.thread_id
        AND kioski.messages.body=EXCLUDED.body RETURNING thread_id
    ) SELECT thread_id FROM sent`;
    if (!row) throw problem(404, 'Listing unavailable for contact');
    if (forward) await forward({thread:row.thread_id,author:account.id,messageId,message}).catch(()=>{});
    return result(row, 201);
  }
  const thread = id(body.thread);
  await quota(sql, 'reply:' + account.id, 40, 600);
  const [row] = await sql`WITH participant AS (
    SELECT t.id,t.seller_id,t.buyer_id FROM kioski.threads t
    LEFT JOIN kioski.chat_inbox_state s ON s.thread_id=t.id AND s.account_id=${account.id}
    WHERE t.id=${thread} AND (t.buyer_id=${account.id} OR t.seller_id=${account.id})
      AND (s.hidden_through IS NULL OR EXISTS (SELECT FROM kioski.messages m
        WHERE m.thread_id=t.id AND m.sequence>s.hidden_through))
  ), permit AS (
    INSERT INTO kioski.chat_relationships AS r (seller_id,buyer_id) SELECT seller_id,buyer_id FROM participant
    ON CONFLICT (seller_id,buyer_id) DO UPDATE SET blocked=r.blocked WHERE NOT r.blocked RETURNING seller_id,buyer_id
  )
    INSERT INTO kioski.messages (id,thread_id,author_id,body)
    SELECT ${messageId},id,${account.id},${message} FROM participant JOIN permit USING (seller_id,buyer_id)
    ON CONFLICT (author_id,id) DO UPDATE SET body=EXCLUDED.body
    WHERE kioski.messages.author_id=EXCLUDED.author_id AND kioski.messages.thread_id=EXCLUDED.thread_id
      AND kioski.messages.body=EXCLUDED.body RETURNING thread_id`;
  if (!row) throw problem(404, 'Conversation unavailable');
  if (forward) await forward({thread:row.thread_id,author:account.id,messageId,message}).catch(()=>{});
  return result(row, 201);
}
