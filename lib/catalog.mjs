import {textField, uuid} from './security.mjs';
import {problem, result} from './http.mjs';
import {quota} from './accounts.mjs';
import {categoryTemplate} from '../shared/category-templates.mjs';
import {maxCartItems} from '../shared/buyer-cart.mjs';
import {maxListingTags,maxTagLength,tagLocales} from '../shared/listing-tags.mjs';
import {marketGroups,countryCodes} from '../shared/market-directory.mjs';
import {currencyPrecision,normalizePrice} from '../shared/currencies.mjs';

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

const listingStates = ['draft','active','paused','sold','archived'];
const conditions = ['new','used','refurbished'];
const optionalText = (value, limit) => {
  if (value === undefined || value === null || value === '') return null;
  const text = textField(value, limit);
  if (text.includes('\0')) throw problem(400, 'Check the required fields');
  return text || null;
};

function listingPhotos(value) {
  if (!Array.isArray(value) || value.length > 6) throw problem(400, 'Choose up to six photos');
  const photos = value.map(photo => ({id:id(photo?.id),alt:optionalText(photo?.alt,160)||''}));
  if (new Set(photos.map(photo => photo.id)).size !== photos.length) throw problem(400, 'Choose each photo once');
  return photos;
}

function listingTags(value) {
  const invalid = () => problem(400,'Check the listing tags');
  if (!Array.isArray(value) || value.length > maxListingTags) throw invalid();
  const label = text => {
    if (typeof text !== 'string' || !text.trim() || text.length > maxTagLength || /[\u0000-\u001f\u007f]/.test(text)) throw invalid();
    return text.trim().normalize('NFC');
  };
  const tags = value.map(tag => {
    const translations = tag?.translations ?? {};
    if (!translations || typeof translations !== 'object' || Array.isArray(translations)) throw invalid();
    const entries = Object.entries(translations).map(([locale,value]) => {
      if (!tagLocales.includes(locale)) throw invalid();
      return [locale,label(value)];
    });
    return {label:label(tag?.label),translations:Object.fromEntries(entries)};
  });
  if (new Set(tags.map(tag=>tag.label.toLowerCase())).size!==tags.length) throw invalid();
  return JSON.stringify(tags);
}

function locationInput(country,city) {
  const code=country ? String(country).toUpperCase() : null;
  const place=optionalText(city,100);
  if(code&&!countryCodes.includes(code))throw problem(400,'Choose a valid country');
  if(place&&!code)throw problem(400,'Choose a country for the city');
  return {country:code,city:place};
}

export function listingInput(body) {
  const price = normalizePrice(body.price,body.currency);
  if (price===null || !conditions.includes(body.condition)) {
    throw problem(400, 'Check the price, currency, and condition');
  }
  return {title:field(body.title,120),description:field(body.description,3000),
    price,currency:body.currency,condition:body.condition,market:id(body.market),category:id(body.category),
    pickupArea:optionalText(body.pickup_area,120),shipping:body.shipping===true,...locationInput(body.country,body.city)};
}

export async function publicCatalog(sql, route, query) {
  if (route === 'vendor') {
    const vendor = id(query.get('id'));
    const [profile] = await sql`SELECT a.vendor_id AS id,a.seller_name AS name,a.vendor_bio AS bio,
      (SELECT jsonb_build_object('average',round(avg(score),1),'count',count(*))
        FROM kioski.ratings WHERE seller_id=a.id AND listing_id IS NULL) AS rating
      FROM kioski.accounts a WHERE a.vendor_id=${vendor} AND a.seller_name IS NOT NULL`;
    if (!profile) throw problem(404, 'Vendor unavailable.');
    return result(profile);
  }
  if (route === 'cart-items') {
    const requested = query.get('ids');
    if (!requested) return result({items: []});
    if (requested.length > maxCartItems * 37 - 1) throw problem(400, 'The cart can hold up to 40 listings.');
    const ids = requested.split(',').map(value => id(value).toLowerCase());
    if (ids.length > maxCartItems) throw problem(400, 'The cart can hold up to 40 listings.');
    const rows = await sql`SELECT l.id,l.title,l.price::text,l.currency,a.seller_name,m.name AS market,
      dense_rank() OVER (ORDER BY l.seller_id)::int AS seller_group,
      (l.photos->0) || jsonb_strip_nulls(jsonb_build_object('thumb_cid',cover.thumbnail_cid)) AS cover
      FROM kioski.listings l JOIN kioski.accounts a ON a.id=l.seller_id
      JOIN kioski.markets m ON m.id=l.market_id
      LEFT JOIN kioski.listing_images cover ON cover.id=(l.photos->0->>'id')::uuid AND cover.listing_id=l.id
      WHERE l.id=ANY(${ids}::uuid[]) AND l.status='active' AND NOT l.moderated`;
    return result({items: rows});
  }
  if (route === 'market') {
    const address = slug(query.get('slug'));
    const [market] = await sql`SELECT id,slug,name,description,market_group,country,city,version FROM kioski.markets WHERE slug=${address}`;
    if (!market) throw problem(404, 'Market unavailable');
    return result(market);
  }
  if (route === 'markets') {
    const before = query.has('after') ? slug(query.get('after')) : null;
    const search = (query.get('q') || '').trim();
    if (search.length > 80 || search.includes('\0')) throw problem(400, 'Search is too long');
    const {country,city}=locationInput(query.get('country'),query.get('city'));
    const group=query.get('group');
    if(group&&!Object.hasOwn(marketGroups,group))throw problem(400,'Choose a valid market group');
    const rows = await sql`SELECT id,slug,name,description,market_group,country,city,version FROM kioski.markets
      WHERE (${country}::text IS NULL OR country=${country})
      AND (${city}::text IS NULL OR lower(city)=lower(${city}))
      AND (${group}::text IS NULL OR market_group=${group}) AND (${before}::text IS NULL OR slug>${before}) AND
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
      l.created_at,l.pickup_area,l.shipping,l.tags,coalesce((
        SELECT jsonb_agg(p.photo || jsonb_strip_nulls(jsonb_build_object(
          'thumb_cid',i.thumbnail_cid,'detail_cid',i.detail_cid)) ORDER BY p.position)
        FROM jsonb_array_elements(l.photos) WITH ORDINALITY AS p(photo,position)
        LEFT JOIN kioski.listing_images i ON i.id=(p.photo->>'id')::uuid AND i.listing_id=l.id
      ),'[]'::jsonb) AS photos,m.name AS market,m.slug AS market_slug,
      c.name AS category,c.template_key AS category_template,a.seller_name,a.vendor_id,
      coalesce(l.country,m.country) AS country,CASE WHEN l.country IS NOT NULL THEN l.city ELSE m.city END AS city,
      (SELECT jsonb_build_object('average',round(avg(score),1),'count',count(*))
        FROM kioski.ratings WHERE seller_id=l.seller_id AND listing_id=l.id) AS rating
      FROM kioski.listings l JOIN kioski.markets m ON m.id=l.market_id
      JOIN kioski.categories c ON c.id=l.category_id JOIN kioski.accounts a ON a.id=l.seller_id
      WHERE l.id=${listing} AND l.status='active' AND NOT l.moderated`;
    if (!row) throw problem(404, 'Listing unavailable');
    return result(row);
  }
  const before = cursor(query.get('before'));
  const market = query.has('market') ? id(query.get('market')) : null;
  const category = query.has('category') ? id(query.get('category')) : null;
  const template = query.get('template');
  const vendor = query.has('vendor') ? id(query.get('vendor')) : null;
  if (category && !market) throw problem(400, 'Choose a market first');
  if (template !== null && !categoryTemplate(template)) throw problem(400, 'Choose a valid suggested category');
  const search = (query.get('q') || '').trim();
  if (search.length > 120 || search.includes('\0')) throw problem(400, 'Search is too long');
  const {country,city}=locationInput(query.get('country'),query.get('city'));
  const group=query.get('group');
  if(group&&!Object.hasOwn(marketGroups,group))throw problem(400,'Choose a valid market group');
  const rows = await sql`SELECT l.id,l.title,left(l.description,180) AS description,l.price::text,
    l.currency,l.condition,l.position::text,l.tags,l.photos->0 || jsonb_strip_nulls(jsonb_build_object(
      'thumb_cid',cover.thumbnail_cid)) AS cover,m.name AS market,coalesce(l.country,m.country) AS country,
    CASE WHEN l.country IS NOT NULL THEN l.city ELSE m.city END AS city,c.name AS category,c.template_key AS category_template
    FROM kioski.listings l JOIN kioski.markets m ON m.id=l.market_id
    JOIN kioski.categories c ON c.id=l.category_id
    LEFT JOIN kioski.listing_images cover ON cover.id=(l.photos->0->>'id')::uuid AND cover.listing_id=l.id
    WHERE l.status='active' AND NOT l.moderated AND
    (${group}::text IS NULL OR m.market_group=${group}) AND
    (${country}::text IS NULL OR coalesce(l.country,m.country)=${country}) AND
    (${city}::text IS NULL OR lower(CASE WHEN l.country IS NOT NULL THEN l.city ELSE m.city END)=lower(${city})) AND
    (${before}::bigint IS NULL OR l.position<${before}::bigint) AND
    (${market}::uuid IS NULL OR l.market_id=${market}) AND
    (${vendor}::uuid IS NULL OR l.seller_id=(SELECT id FROM kioski.accounts WHERE vendor_id=${vendor})) AND
    (${category}::uuid IS NULL OR l.category_id=${category}) AND
    (${template}::text IS NULL OR c.template_key=${template}) AND
    (${search}='' OR l.search @@ websearch_to_tsquery('simple',${search})
      OR jsonb_to_tsvector('simple'::regconfig,l.tags,'["string"]'::jsonb) @@ websearch_to_tsquery('simple',${search}))
    ORDER BY l.position DESC LIMIT 25`;
  return result(page(rows, 'position'));
}

export async function sellerCatalog(sql, route, account, body, query, pinPhotos) {
  if (route === 'seller') {
    const name = field(body.name, 80);
    await quota(sql, 'profile:' + account.id, 12, 3600);
    const bio = body.bio === undefined ? undefined : optionalText(body.bio,500);
    const [seller] = await sql`UPDATE kioski.accounts SET seller_name=${name},vendor_id=coalesce(vendor_id,gen_random_uuid()),
      vendor_bio=CASE WHEN ${bio !== undefined} THEN ${bio ?? null} ELSE vendor_bio END
      WHERE id=${account.id} RETURNING seller_name,vendor_id,vendor_bio`;
    return result(seller);
  }
  if (route === 'my-listings') {
    const before = cursor(query.get('before'));
    const status = query.get('status');
    if (status && !listingStates.includes(status)) throw problem(400, 'Choose a valid listing status');
    const search = optionalText(query.get('q'),120) || '';
    const rows = await sql`SELECT l.id,l.title,l.description,l.price::text,l.currency,l.condition,l.status,l.moderated,l.pending_flag IS NOT NULL AS under_review,l.version,l.position::text,
        l.market_id,l.category_id,
        l.archived_from,l.photos->0 AS cover,m.name AS market
      FROM kioski.listings l LEFT JOIN kioski.markets m ON m.id=l.market_id
      WHERE l.seller_id=${account.id} AND (${before}::bigint IS NULL OR l.position<${before}::bigint)
        AND (${status}::text IS NULL OR l.status=${status})
        AND (${search}='' OR strpos(lower(coalesce(l.title,'')),lower(${search}))>0)
      ORDER BY l.position DESC LIMIT 25`;
    return result(page(rows,'position'));
  }
  if (route === 'my-listing') {
    const listing=id(query.get('id'));
    const [row]=await sql`SELECT l.id,l.title,l.description,l.price::text,l.currency,l.condition,l.status,l.moderated,
      l.market_id,l.category_id,l.version,l.photos,l.tags,l.pickup_area,l.shipping,l.country,l.city,
      m.name AS market_name,m.slug AS market_slug,m.country AS market_country,m.city AS market_city,c.name AS category_name,c.template_key AS category_template
      FROM kioski.listings l LEFT JOIN kioski.markets m ON m.id=l.market_id
      LEFT JOIN kioski.categories c ON c.id=l.category_id
      WHERE l.id=${listing} AND l.seller_id=${account.id}`;
    if (!row) throw problem(404, 'Listing unavailable');
    return result(row);
  }
  if (route === 'my-markets') {
    const after = query.has('after') ? slug(query.get('after')) : null;
    const market = query.has('id') ? id(query.get('id')) : null;
    const rows = await sql`SELECT id,slug,name,description,market_group,country,city,version FROM kioski.markets
      WHERE owner_id=${account.id} AND (${market}::uuid IS NULL OR id=${market})
      AND (${after}::text IS NULL OR slug>${after}) ORDER BY slug LIMIT 25`;
    return result(page(rows, 'slug'));
  }
  if (!account.seller_name) throw problem(403, 'Create a seller profile first');
  if (route === 'markets'||route==='update-market') {
    const address = route==='markets'?slug(body.slug):null;
    const name = field(body.name, 80);
    const description = field(body.description, 500);
    const group=body.market_group||'other';
    if(!Object.hasOwn(marketGroups,group))throw problem(400,'Choose a valid market group');
    const {country,city}=locationInput(body.country,body.city);
    if(route==='update-market'){
      const market=id(body.id);
      if(!Number.isSafeInteger(body.version)||body.version<1||body.version>=2147483647)throw problem(400,'Invalid market update');
      await quota(sql,'market:update:'+account.id,30,3600);
      const [row]=await sql`UPDATE kioski.markets SET name=${name},description=${description},
        market_group=${group},country=${country},city=${city},version=version+1
        WHERE id=${market} AND owner_id=${account.id} AND version=${body.version}
        RETURNING id,slug,name,description,market_group,country,city,version`;
      if(!row)throw problem(409,'Market changed or is unavailable. Refresh and try again.');
      return result(row);
    }
    await quota(sql, 'market:create:' + account.id, 5, 86400);
    const [row] = await sql`INSERT INTO kioski.markets (owner_id,slug,name,description,market_group,country,city)
      VALUES (${account.id},${address},${name},${description},${group},${country},${city})
      RETURNING id,slug,name,description,market_group,country,city,version`;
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
      (seller_id,market_id,category_id,title,description,price,currency,condition,tags,country,city)
      VALUES (${account.id},${p.market},${p.category},${p.title},${p.description},${p.price},${p.currency},${p.condition},
        ${listingTags(body.tags ?? [])}::jsonb,${p.country},${p.city})
      RETURNING id,version`;
    return result(row, 201);
  }
  if (route === 'create-draft') {
    const listing=id(body.id);
    await quota(sql,'listing:create:'+account.id,30,3600);
    await sql`INSERT INTO kioski.listings (id,seller_id,status) VALUES (${listing},${account.id},'draft')
      ON CONFLICT(id) DO NOTHING`;
    const [row]=await sql`SELECT id,version FROM kioski.listings
      WHERE id=${listing} AND seller_id=${account.id} AND status='draft'`;
    if(!row)throw problem(409,'Listing changed or is unavailable. Refresh and try again.');
    return result(row,201);
  }
  const listing=id(body.id);
  if (!Number.isSafeInteger(body.version)||body.version<1||body.version>=2147483647) throw problem(400,'Invalid listing update');
  await quota(sql,'listing:update:'+account.id,60,3600);
  if(route==='delete-draft'){
    const [row]=await sql`SELECT kioski.delete_listing_draft(${listing},${account.id},${body.version}) AS deleted`;
    if(!row?.deleted)throw problem(409,'Listing changed or is unavailable. Refresh and try again.');
    return result({id:listing});
  }
  if(route==='listing-state'){
    if(!['pause','resume','sold','archive','restore'].includes(body.action))throw problem(400,'Choose a valid listing action');
    const [row]=await sql`UPDATE kioski.listings SET
      archived_from=CASE WHEN ${body.action}='archive' THEN status ELSE NULL END,
      status=CASE ${body.action} WHEN 'pause' THEN 'paused' WHEN 'resume' THEN 'active' WHEN 'sold' THEN 'sold'
        WHEN 'archive' THEN 'archived' WHEN 'restore' THEN CASE WHEN archived_from='active' THEN 'paused' ELSE archived_from END END,
      version=version+1,updated_at=now()
      WHERE id=${listing} AND seller_id=${account.id} AND version=${body.version}
        AND CASE ${body.action} WHEN 'pause' THEN status='active' WHEN 'resume' THEN status='paused'
          WHEN 'sold' THEN status IN ('active','paused') WHEN 'archive' THEN status<>'archived'
          WHEN 'restore' THEN status='archived' END
      RETURNING id,version,status`;
    if(!row)throw problem(409,'Listing changed or is unavailable. Refresh and try again.');
    if(row.status==='active'&&pinPhotos) await pinPhotos(row.id,account.id,row.version).catch(() => {});
    return result(row);
  }
  const draft=route==='save-draft';
  const publish=route==='publish-draft';
  if(!draft&&!publish&&body.status!==undefined&&!['active','paused','sold'].includes(body.status))throw problem(400,'Invalid listing update');
  const p=draft?{
    title:optionalText(body.title,120),description:optionalText(body.description,3000),
    price:body.price===''||body.price==null?null:body.price,
    currency:body.currency||null,condition:body.condition||null,
    market:body.market?id(body.market):null,category:body.category?id(body.category):null,
    pickupArea:optionalText(body.pickup_area,120),shipping:body.shipping===true,...locationInput(body.country,body.city)
  }:listingInput(body);
  if(draft){
    const price = p.price===null ? null : normalizePrice(p.price,p.currency||'EUR');
    if((p.price!==null&&price===null)||(p.currency&&currencyPrecision(p.currency)===null)||
      (p.condition&&!conditions.includes(p.condition)))throw problem(400,'Check the listing details');
    p.price=price;
  }
  const photos=body.photos===undefined?null:listingPhotos(body.photos);
  const photoJson=photos===null?null:JSON.stringify(photos);
  const tags=body.tags===undefined?null:listingTags(body.tags);
  const [row]=await sql`WITH owned AS MATERIALIZED (
    SELECT id FROM kioski.listings WHERE id=${listing} AND seller_id=${account.id} AND version=${body.version}
      AND pending_flag IS NULL AND (CASE WHEN ${draft||publish} THEN status='draft' ELSE status IN ('active','paused') END) FOR UPDATE
  )
  UPDATE kioski.listings AS l SET market_id=${p.market},category_id=${p.category},title=${p.title},
    description=${p.description},price=${p.price},currency=${p.currency},condition=${p.condition},
    pickup_area=CASE WHEN ${Object.hasOwn(body,'pickup_area')} THEN ${p.pickupArea} ELSE l.pickup_area END,
    country=CASE WHEN ${Object.hasOwn(body,'country')} THEN ${p.country} ELSE l.country END,
    city=CASE WHEN ${Object.hasOwn(body,'country')||Object.hasOwn(body,'city')} THEN ${p.city} ELSE l.city END,
    shipping=CASE WHEN ${Object.hasOwn(body,'shipping')} THEN ${p.shipping} ELSE l.shipping END,photos=coalesce(${photoJson}::jsonb,l.photos),
    tags=coalesce(${tags}::jsonb,l.tags),
    status=coalesce(${publish?'active':draft?'draft':body.status??null},l.status),version=l.version+1,updated_at=now()
  FROM owned WHERE l.id=owned.id AND (${p.market}::uuid IS NULL OR EXISTS (
    SELECT FROM kioski.markets m WHERE m.id=${p.market})) AND
    (${p.category}::uuid IS NULL OR EXISTS (SELECT FROM kioski.categories c WHERE c.id=${p.category} AND c.market_id=${p.market}))
    AND NOT EXISTS (SELECT FROM jsonb_array_elements(coalesce(${photoJson}::jsonb,'[]')) photo
      WHERE NOT EXISTS (SELECT FROM kioski.listing_images i WHERE i.listing_id=l.id
        AND i.id=(photo->>'id')::uuid AND i.state='ready'))
  RETURNING l.id,l.version,l.status`;
  if (!row) throw problem(409, 'Listing changed or is unavailable. Refresh and try again.');
  if(row.status==='active'&&pinPhotos) await pinPhotos(row.id,account.id,row.version).catch(() => {});
  return result(row);
}
