import {textField, uuid} from './security.mjs';
import {problem, result} from './http.mjs';
import {quota} from './accounts.mjs';
import {categoryTemplate} from '../shared/category-templates.mjs';

export function field(value, max) {
  const text = textField(value, max);
  if (text.length < 2 || text.includes('\0')) throw problem(400, 'Check the required fields');
  return text;
}

export function id(value) {
  if (typeof value !== 'string' || !uuid(value)) throw problem(400, 'Invalid identifier');
  return value;
}

export function cursor(value, type = 'number') {
  if (value === null) return null;
  if (type === 'uuid') return id(value);
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,18}$/.test(value) ||
      BigInt(value) > 9223372036854775807n) throw problem(400, 'Invalid page cursor');
  return value;
}

export function page(rows, key) {
  const items = rows.slice(0, 24);
  return {items, next: rows.length > 24 ? items.at(-1)[key] : null};
}

export function slug(value) {
  if (typeof value !== 'string' || value.length > 48 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) {
    throw problem(400, 'Use lowercase letters, numbers, and hyphens for the market address');
  }
  return value;
}

export function listingInput(body) {
  if (typeof body.price !== 'string' || !/^(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,2})?$/.test(body.price) ||
      !['EUR','USD','GBP'].includes(body.currency) ||
      !['new','used','refurbished'].includes(body.condition)) throw problem(400, 'Check the price, currency, and condition');
  return {...body, title: field(body.title, 120), description: field(body.description, 3000),
    market: id(body.market), category: id(body.category)};
}

export async function publicCatalog(sql, route, query) {
  if (route === 'market') {
    const address = slug(query.get('slug'));
    const [market] = await sql`SELECT id,slug,name,description FROM kioski.markets WHERE slug=${address}`;
    if (!market) throw problem(404, 'Market unavailable');
    return result(market);
  }
  if (route === 'markets') {
    const before = query.has('after') ? slug(query.get('after')) : null;
    const search = (query.get('q') || '').trim();
    if (search.length > 80 || search.includes('\0')) throw problem(400, 'Search is too long');
    const rows = await sql`SELECT id,slug,name,description FROM kioski.markets
      WHERE (${before}::text IS NULL OR slug>${before}) AND
      (${search}='' OR search @@ websearch_to_tsquery('simple',${search}))
      ORDER BY slug LIMIT 25`;
    return result(page(rows, 'slug'));
  }
  if (route === 'categories') {
    const market = id(query.get('market'));
    const after = query.has('after') ? id(query.get('after')) : null;
    const rows = await sql`SELECT id,name,template_key FROM kioski.categories
      WHERE market_id=${market} AND (${after}::uuid IS NULL OR id>${after}) ORDER BY id LIMIT 25`;
    return result(page(rows, 'id'));
  }
  if (route === 'listing') {
    const listing = id(query.get('id'));
    const [row] = await sql`SELECT l.id,l.title,l.description,l.price::text,l.currency,l.condition,
      l.created_at,m.name AS market,c.name AS category,c.template_key AS category_template,a.seller_name
      FROM kioski.listings l JOIN kioski.markets m ON m.id=l.market_id
      JOIN kioski.categories c ON c.id=l.category_id JOIN kioski.accounts a ON a.id=l.seller_id
      WHERE l.id=${listing} AND l.status='active' AND NOT l.moderated`;
    if (!row) throw problem(404, 'Listing unavailable');
    return result(row);
  }
  const before = cursor(query.get('before'));
  const market = query.has('market') ? id(query.get('market')) : null;
  const category = query.has('category') ? id(query.get('category')) : null;
  if (category && !market) throw problem(400, 'Choose a market first');
  const search = (query.get('q') || '').trim();
  if (search.length > 120 || search.includes('\0')) throw problem(400, 'Search is too long');
  const rows = await sql`SELECT l.id,l.title,left(l.description,180) AS description,l.price::text,
    l.currency,l.condition,l.position::text,m.name AS market,c.name AS category,c.template_key AS category_template
    FROM kioski.listings l JOIN kioski.markets m ON m.id=l.market_id
    JOIN kioski.categories c ON c.id=l.category_id
    WHERE l.status='active' AND NOT l.moderated AND
    (${before}::bigint IS NULL OR l.position<${before}::bigint) AND
    (${market}::uuid IS NULL OR l.market_id=${market}) AND
    (${category}::uuid IS NULL OR l.category_id=${category}) AND
    (${search}='' OR l.search @@ websearch_to_tsquery('simple',${search}))
    ORDER BY l.position DESC LIMIT 25`;
  return result(page(rows, 'position'));
}

export async function sellerCatalog(sql, route, account, body, query) {
  if (route === 'seller') {
    const name = field(body.name, 80);
    await quota(sql, 'profile:' + account.id, 12, 3600);
    await sql`UPDATE kioski.accounts SET seller_name=${name} WHERE id=${account.id}`;
    return result({seller_name: name});
  }
  if (route === 'my-listings') {
    const before = cursor(query.get('before'));
    const rows = await sql`SELECT id,title,description,price::text,currency,condition,status,moderated,
      market_id,category_id,version,position::text FROM kioski.listings
      WHERE seller_id=${account.id} AND (${before}::bigint IS NULL OR position<${before}::bigint)
      ORDER BY position DESC LIMIT 25`;
    return result(page(rows, 'position'));
  }
  if (route === 'my-markets') {
    const after = query.has('after') ? slug(query.get('after')) : null;
    const rows = await sql`SELECT id,slug,name,description FROM kioski.markets
      WHERE owner_id=${account.id} AND (${after}::text IS NULL OR slug>${after}) ORDER BY slug LIMIT 25`;
    return result(page(rows, 'slug'));
  }
  if (!account.seller_name) throw problem(403, 'Create a seller profile first');
  if (route === 'markets') {
    const address = slug(body.slug);
    const name = field(body.name, 80);
    const description = field(body.description, 500);
    await quota(sql, 'market:create:' + account.id, 5, 86400);
    const [row] = await sql`INSERT INTO kioski.markets (owner_id,slug,name,description)
      VALUES (${account.id},${address},${name},${description}) RETURNING id,slug,name,description`;
    return result(row, 201);
  }
  if (route === 'categories') {
    const market = id(body.market);
    const key = body.template ?? null;
    const template = categoryTemplate(key);
    if (key !== null && !template) throw problem(400, 'Choose a valid suggested category');
    const name = template?.en || field(body.name, 80);
    await quota(sql, 'category:create:' + account.id, 30, 3600);
    const [row] = await sql`INSERT INTO kioski.categories (market_id,name,template_key)
      SELECT id,${name},${key} FROM kioski.markets WHERE id=${market} AND owner_id=${account.id}
      RETURNING id,name,template_key`;
    if (!row) throw problem(404, 'Market unavailable for this account');
    return result(row, 201);
  }
  if (route === 'listings') {
    const p = listingInput(body);
    await quota(sql, 'listing:create:' + account.id, 30, 3600);
    const [row] = await sql`INSERT INTO kioski.listings
      (seller_id,market_id,category_id,title,description,price,currency,condition)
      VALUES (${account.id},${p.market},${p.category},${p.title},${p.description},${p.price},${p.currency},${p.condition})
      RETURNING id,version`;
    return result(row, 201);
  }
  const listing = id(body.id);
  if (!Number.isSafeInteger(body.version) || body.version < 1 || body.version >= 2147483647 ||
      !['active','paused','sold'].includes(body.status)) throw problem(400, 'Invalid listing update');
  const p = listingInput(body);
  await quota(sql, 'listing:update:' + account.id, 60, 3600);
  const [row] = await sql`UPDATE kioski.listings SET category_id=${p.category},title=${p.title},
      description=${p.description},price=${p.price},currency=${p.currency},condition=${p.condition},
      status=${body.status},version=version+1
      WHERE id=${listing} AND seller_id=${account.id} AND version=${body.version}
        AND market_id=${p.market} AND status<>'sold'
      RETURNING id,version`;
  if (!row) throw problem(409, 'Listing changed or is unavailable. Refresh and try again.');
  return result(row);
}
