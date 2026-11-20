import {textField, uuid} from './security.mjs';
import {problem, result} from './http.mjs';
import {quota} from './accounts.mjs';
import {categoryTemplate} from '../shared/category-templates.mjs';
import {maxCartItems} from '../shared/buyer-cart.mjs';
import {maxListingTags,maxTagLength,tagLocales} from '../shared/listing-tags.mjs';
import {countryCodes,openRegionSlug} from '../shared/market-directory.mjs';
import {currencyPrecision,normalizePrice} from '../shared/currencies.mjs';
import {bottleConditions,sweetnessLevels,wineFields} from '../shared/wine.mjs';
import {grapeSearchName,grapeVarieties,matchingGrapeIds,maxWineVarieties,wineBlends} from '../shared/wine-varieties.mjs';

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
const conditions = Object.keys(bottleConditions);
const optionalText = (value, limit) => {
  if (value === undefined || value === null || value === '') return null;
  const text = textField(value, limit);
  if (text.includes('\0')) throw problem(400, 'Check the required fields');
  return text || null;
};

function websiteInput(value) {
  if (value === '' || value === null) return null;
  const address = typeof value === 'string' ? value.trim() : '';
  const url = /^https?:\/\//i.test(address) && URL.parse(address);
  if (!url || !url.hostname || url.username || url.password ||
      address.length > 2048 || url.href.length > 2048 || /[\s\u0000-\u001f\u007f\\]/.test(address)) {
    throw problem(400, 'Enter a valid website URL beginning with https:// or http://.');
  }
  return url.href;
}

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

function wineCountryInput(value) {
  const code = optionalText(value,2)?.toUpperCase() ?? null;
  if (code && !countryCodes.includes(code)) throw problem(400,'Choose a valid wine origin country.');
  return code;
}

function marketGroupInput(value) {
  if (value === 'other') throw problem(400,'Choose a valid market group');
  return value ? slug(value) : null;
}

function vintageInput(value) {
  const vintage = optionalText(value,4)?.toLowerCase();
  if (vintage && vintage !== 'nv' && (!/^\d{4}$/.test(vintage) ||
      Number(vintage) < 1700 || Number(vintage) > new Date().getUTCFullYear())) {
    throw problem(400,'Enter a valid vintage year or choose non-vintage.');
  }
  return vintage ?? null;
}

function wineInput(value, draft = false) {
  if (value !== undefined && (!value || typeof value !== 'object' || Array.isArray(value) ||
    Object.keys(value).some(key => key !== 'varieties' && !Object.hasOwn(wineFields,key)))) throw problem(400,'Check the wine details.');
  const wine = {};
  for (const [key,{max}] of Object.entries(wineFields)) {
    const text = key === 'vintage' ? vintageInput(value?.[key]) :
      key === 'origin_country' ? wineCountryInput(value?.[key]) : optionalText(value?.[key],max);
    if (text) wine[key] = text;
  }
  const varieties = value?.varieties ?? [];
  if (!Array.isArray(varieties) || varieties.length > maxWineVarieties ||
      varieties.some(id => typeof id !== 'string' || !Object.hasOwn(grapeVarieties,id))) {
    throw problem(400,'Choose valid grape varieties.');
  }
  if (varieties.length) wine.varieties = [...new Set(varieties)];
  if (wine.blend && !Object.hasOwn(wineBlends,wine.blend)) throw problem(400,'Choose a valid blend.');
  if (!draft && (!wine.producer || !wine.vintage)) throw problem(400,'Enter the producer and vintage.');
  if (wine.sweetness && !Object.hasOwn(sweetnessLevels,wine.sweetness)) throw problem(400,'Choose a valid sweetness level.');
  for (const key of ['volume','quantity']) {
    if (wine[key] && !/^[1-9]\d*$/.test(wine[key])) throw problem(400,'Use whole numbers for bottle size and quantity.');
  }
  if (wine.abv && (!/^\d{1,2}(\.\d{1,2})?$/.test(wine.abv) || Number(wine.abv)>100)) {
    throw problem(400,'Enter a valid alcohol percentage.');
  }
  return wine;
}

async function requireApprovedPlacement(sql,market,category,wine,required = false) {
  const [row]=await sql`SELECT m.slug,m.origin_country FROM adega.markets m WHERE m.id=${market} AND m.approved
    AND (${category}::uuid IS NULL OR EXISTS (SELECT FROM adega.categories c WHERE c.id=${category} AND c.market_id=m.id))`;
  if(!row)throw problem(400,'Choose a wine region and type.');
  if (required && row.slug === openRegionSlug && !wine.origin) throw problem(400,'Enter the wine’s region of origin.');
  if (row.origin_country && wine.origin_country && wine.origin_country !== row.origin_country) {
    throw problem(400,'The wine country must match the region.');
  }
}

export function listingInput(body) {
  const price = normalizePrice(body.price,body.currency);
  if (price===null || !conditions.includes(body.condition)) {
    throw problem(400, 'Check the price, currency, and condition');
  }
  return {title:field(body.title,120),description:field(body.description,3000),
    price,currency:body.currency,condition:body.condition,wine:wineInput(body.wine),market:id(body.market),category:id(body.category),
    pickupArea:optionalText(body.pickup_area,120),shipping:body.shipping===true,...locationInput(body.country,body.city)};
}

export async function publicCatalog(sql, route, query) {
  if (route === 'vendor') {
    const vendor = id(query.get('id'));
    const [profile] = await sql`SELECT a.vendor_id AS id,a.seller_name AS name,a.vendor_bio AS bio,
      a.vendor_website AS website,a.vendor_photo_id AS photo_id,
      (SELECT jsonb_build_object('average',round(avg(score),1),'count',count(*))
        FROM adega.ratings WHERE seller_id=a.id AND listing_id IS NULL) AS rating
      FROM adega.accounts a WHERE a.vendor_id=${vendor} AND a.seller_name IS NOT NULL`;
    if (!profile) throw problem(404, 'Vendor unavailable.');
    return result(profile);
  }
  if (route === 'cart-items') {
    const requested = query.get('ids');
    if (!requested) return result({items: []});
    if (requested.length > maxCartItems * 37 - 1) throw problem(400, 'You can save up to 40 items.');
    const ids = requested.split(',').map(value => id(value).toLowerCase());
    if (ids.length > maxCartItems) throw problem(400, 'You can save up to 40 items.');
    const rows = await sql`SELECT l.id,l.title,l.price::text,l.currency,a.seller_name,m.name AS market,
      dense_rank() OVER (ORDER BY l.seller_id)::int AS seller_group,
      (l.photos->0) || jsonb_strip_nulls(jsonb_build_object('thumb_cid',cover.thumbnail_cid)) AS cover
      FROM adega.listings l JOIN adega.accounts a ON a.id=l.seller_id
      JOIN adega.markets m ON m.id=l.market_id
      LEFT JOIN adega.listing_images cover ON cover.id=(l.photos->0->>'id')::uuid AND cover.listing_id=l.id
      WHERE l.id=ANY(${ids}::uuid[]) AND l.status='active' AND NOT l.moderated`;
    return result({items: rows});
  }
  if (route === 'wine-regions') {
    const [regions,customOrigins] = await Promise.all([
      sql`SELECT id,slug,name,origin_country,approved FROM adega.markets WHERE approved ORDER BY name,slug`,
      sql`SELECT DISTINCT l.wine->>'origin_country' AS country FROM adega.listings l
        JOIN adega.markets m ON m.id=l.market_id WHERE m.slug='international' AND m.approved
        AND l.status='active' AND NOT l.moderated AND l.wine ? 'origin_country'`
    ]);
    const countries = [...new Set([...regions.map(region=>region.origin_country),...customOrigins.map(row=>row.country)])]
      .filter(code=>countryCodes.includes(code));
    return result({regions,countries});
  }
  if (route === 'market') {
    const address = slug(query.get('slug'));
    const [market] = await sql`SELECT id,slug,name,description,market_group,country,city,version,approved,origin_country FROM adega.markets WHERE slug=${address}`;
    if (!market) throw problem(404, 'Market unavailable');
    return result(market);
  }
  if (route === 'markets') {
    const before = query.has('after') ? slug(query.get('after')) : null;
    const search = (query.get('q') || '').trim();
    if (search.length > 80 || search.includes('\0')) throw problem(400, 'Search is too long');
    const {country,city}=locationInput(query.get('country'),query.get('city'));
    const group=marketGroupInput(query.get('group'));
    const originCountry=wineCountryInput(query.get('origin_country'));
    const rows = await sql`SELECT id,slug,name,description,market_group,country,city,version,approved,origin_country FROM adega.markets
      WHERE approved
      AND (${originCountry}::text IS NULL OR origin_country=${originCountry})
      AND (${group}::text IS NULL OR market_group=${group}) AND (${before}::text IS NULL OR slug>${before}) AND
      (${search}='' OR search @@ websearch_to_tsquery('simple',${search}))
      ORDER BY slug LIMIT 25`;
    return result(page(rows, 'slug'));
  }
  if (route === 'categories') {
    const market = id(query.get('market'));
    const after = query.has('after') ? id(query.get('after')) : null;
    const rows = await sql`SELECT id,name,template_key FROM adega.categories
      WHERE market_id=${market} AND (${after}::uuid IS NULL OR id>${after}) ORDER BY id LIMIT 25`;
    return result(page(rows, 'id'));
  }
  if (route === 'listing') {
    const listing = id(query.get('id'));
    const [row] = await sql`SELECT l.id,l.title,l.description,l.price::text,l.currency,l.condition,
      l.created_at,l.pickup_area,l.shipping,l.tags,l.wine,coalesce((
        SELECT jsonb_agg(p.photo || jsonb_strip_nulls(jsonb_build_object(
          'thumb_cid',i.thumbnail_cid,'detail_cid',i.detail_cid)) ORDER BY p.position)
        FROM jsonb_array_elements(l.photos) WITH ORDINALITY AS p(photo,position)
        LEFT JOIN adega.listing_images i ON i.id=(p.photo->>'id')::uuid AND i.listing_id=l.id
      ),'[]'::jsonb) AS photos,m.name AS market,m.slug AS market_slug,
      coalesce(m.origin_country,l.wine->>'origin_country') AS origin_country,
      c.name AS category,c.template_key AS category_template,a.seller_name,a.vendor_id,
      coalesce(l.country,m.country) AS country,CASE WHEN l.country IS NOT NULL THEN l.city ELSE m.city END AS city,
      (SELECT jsonb_build_object('average',round(avg(score),1),'count',count(*))
        FROM adega.ratings WHERE seller_id=l.seller_id AND listing_id=l.id) AS rating
      FROM adega.listings l JOIN adega.markets m ON m.id=l.market_id
      JOIN adega.categories c ON c.id=l.category_id JOIN adega.accounts a ON a.id=l.seller_id
      WHERE l.id=${listing} AND l.status='active' AND NOT l.moderated AND m.approved`;
    if (!row) throw problem(404, 'Listing unavailable');
    return result(row);
  }
  const before = cursor(query.get('before'));
  const market = query.has('market') ? id(query.get('market')) : null;
  const category = query.has('category') ? id(query.get('category')) : null;
  const template = query.get('template');
  const region = query.has('region') ? slug(query.get('region')) : null;
  const originCountry = wineCountryInput(query.get('origin_country'));
  const currency = query.get('currency') || null;
  if (currency && currencyPrecision(currency) === null) throw problem(400,'Choose a valid currency.');
  const vintage = vintageInput(query.get('vintage'));
  const grape = optionalText(query.get('grape'),80);
  const grapeIds = grape ? matchingGrapeIds(grape) : [];
  const variety = optionalText(query.get('variety'),48);
  if (variety && !Object.hasOwn(grapeVarieties,variety)) throw problem(400,'Choose valid grape varieties.');
  const varietyNames = variety ? grapeVarieties[variety].map(grapeSearchName) : [];
  const blend = optionalText(query.get('blend'),32);
  if (blend && blend !== 'any' && !Object.hasOwn(wineBlends,blend)) throw problem(400,'Choose a valid blend.');
  const sweetness = query.get('sweetness') || null;
  if (sweetness && !Object.hasOwn(sweetnessLevels,sweetness)) throw problem(400,'Choose a valid sweetness level.');
  const vendor = query.has('vendor') ? id(query.get('vendor')) : null;
  if (category && !market) throw problem(400, 'Choose a market first');
  if (template !== null && !categoryTemplate(template)) throw problem(400, 'Choose a valid suggested category');
  const search = (query.get('q') || '').trim();
  if (search.length > 120 || search.includes('\0')) throw problem(400, 'Search is too long');
  const {country,city}=locationInput(query.get('country'),query.get('city'));
  const group=marketGroupInput(query.get('group'));
  const rows = await sql`SELECT l.id,l.title,left(l.description,180) AS description,l.price::text,
    l.currency,l.condition,l.position::text,l.tags,l.wine,l.photos->0 || jsonb_strip_nulls(jsonb_build_object(
      'thumb_cid',cover.thumbnail_cid)) AS cover,m.name AS market,m.slug AS market_slug,
    coalesce(m.origin_country,l.wine->>'origin_country') AS origin_country,coalesce(l.country,m.country) AS country,
    CASE WHEN l.country IS NOT NULL THEN l.city ELSE m.city END AS city,c.name AS category,c.template_key AS category_template
    FROM adega.listings l JOIN adega.markets m ON m.id=l.market_id
    JOIN adega.categories c ON c.id=l.category_id
    LEFT JOIN adega.listing_images cover ON cover.id=(l.photos->0->>'id')::uuid AND cover.listing_id=l.id
    WHERE l.status='active' AND NOT l.moderated AND m.approved AND
    (${group}::text IS NULL OR m.market_group=${group}) AND
    (${country}::text IS NULL OR coalesce(l.country,m.country)=${country}) AND
    (${city}::text IS NULL OR lower(CASE WHEN l.country IS NOT NULL THEN l.city ELSE m.city END)=lower(${city})) AND
    (${before}::bigint IS NULL OR l.position<${before}::bigint) AND
    (${market}::uuid IS NULL OR l.market_id=${market}) AND
    (${region}::text IS NULL OR m.slug=${region}) AND
    (${originCountry}::text IS NULL OR m.origin_country=${originCountry} OR
      (m.slug='international' AND l.wine ? 'origin_country' AND l.wine->>'origin_country'=${originCountry})) AND
    (${currency}::text IS NULL OR l.currency=${currency}) AND
    (${vintage}::text IS NULL OR l.wine->>'vintage'=${vintage}) AND
    (${grape}::text IS NULL OR strpos(lower(l.wine->>'grapes'),lower(${grape}))>0
      OR (l.wine->'varieties') ?| ${grapeIds}::text[]) AND
    -- Compare whole names in older free-text lists, ignoring accents and blend percentages.
    (${variety}::text IS NULL OR (l.wine->'varieties') ? ${variety} OR EXISTS (
      SELECT 1 FROM regexp_split_to_table(
        regexp_replace(lower(regexp_replace(normalize(l.wine->>'grapes',NFD),${'[\u0300-\u036f]'},'','g')),
          '[[:space:]()]*[0-9]+([.,][0-9]+)?[[:space:]]*%[[:space:]()]*',' ','g'),
        '[,;+/&]|[[:space:]]+(and|et|e|y|und|si)[[:space:]]+') AS legacy_grape(value)
      WHERE trim(regexp_replace(value,'[-’''·[:space:]]+',' ','g'))=ANY(${varietyNames}::text[]))) AND
    (${blend}::text IS NULL OR l.wine->>'blend'=${blend} OR
      (${blend}='any' AND (l.wine ? 'blend' OR jsonb_array_length(l.wine->'varieties')>1))) AND
    (${sweetness}::text IS NULL OR l.wine->>'sweetness'=${sweetness}) AND
    (${vendor}::uuid IS NULL OR l.seller_id=(SELECT id FROM adega.accounts WHERE vendor_id=${vendor})) AND
    (${category}::uuid IS NULL OR l.category_id=${category}) AND
    (${template}::text IS NULL OR c.template_key=${template}) AND
    (${search}='' OR l.search @@ websearch_to_tsquery('simple',${search})
      OR m.search @@ websearch_to_tsquery('simple',${search})
      OR jsonb_to_tsvector('simple'::regconfig,l.wine,'["string"]'::jsonb) @@ websearch_to_tsquery('simple',${search})
      OR jsonb_to_tsvector('simple'::regconfig,l.tags,'["string"]'::jsonb) @@ websearch_to_tsquery('simple',${search}))
    ORDER BY l.position DESC LIMIT 25`;
  return result(page(rows, 'position'));
}

export async function sellerCatalog(sql, route, account, body, query, pinPhotos) {
  if (route === 'seller') {
    const name = field(body.name, 80);
    const bio = body.bio === undefined ? undefined : optionalText(body.bio,500);
    const website = body.website === undefined ? undefined : websiteInput(body.website);
    await quota(sql, 'profile:' + account.id, 12, 3600);
    const [seller] = await sql`UPDATE adega.accounts SET seller_name=${name},vendor_id=coalesce(vendor_id,gen_random_uuid()),
      vendor_bio=CASE WHEN ${bio !== undefined} THEN ${bio ?? null} ELSE vendor_bio END,
      vendor_website=CASE WHEN ${website !== undefined} THEN ${website ?? null} ELSE vendor_website END
      WHERE id=${account.id} RETURNING seller_name,vendor_id,vendor_bio,vendor_website`;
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
      FROM adega.listings l LEFT JOIN adega.markets m ON m.id=l.market_id
      WHERE l.seller_id=${account.id} AND (${before}::bigint IS NULL OR l.position<${before}::bigint)
        AND (${status}::text IS NULL OR l.status=${status})
        AND (${search}='' OR strpos(lower(coalesce(l.title,'')),lower(${search}))>0)
      ORDER BY l.position DESC LIMIT 25`;
    return result(page(rows,'position'));
  }
  if (route === 'my-listing') {
    const listing=id(query.get('id'));
    const [row]=await sql`SELECT l.id,l.title,l.description,l.price::text,l.currency,l.condition,l.status,l.moderated,
      l.market_id,l.category_id,l.version,l.photos,l.tags,l.wine,l.pickup_area,l.shipping,l.country,l.city,
      m.name AS market_name,m.slug AS market_slug,m.approved AS market_approved,m.market_group,m.country AS market_country,m.city AS market_city,m.origin_country AS market_origin_country,c.name AS category_name,c.template_key AS category_template
      FROM adega.listings l LEFT JOIN adega.markets m ON m.id=l.market_id
      LEFT JOIN adega.categories c ON c.id=l.category_id
      WHERE l.id=${listing} AND l.seller_id=${account.id}`;
    if (!row) throw problem(404, 'Listing unavailable');
    return result(row);
  }
  if (route === 'my-markets') {
    const after = query.has('after') ? slug(query.get('after')) : null;
    const market = query.has('id') ? id(query.get('id')) : null;
    const rows = await sql`SELECT id,slug,name,description,market_group,country,city,version,approved,origin_country FROM adega.markets
      WHERE owner_id=${account.id} AND (${market}::uuid IS NULL OR id=${market})
      AND (${after}::text IS NULL OR slug>${after}) ORDER BY slug LIMIT 25`;
    return result(page(rows, 'slug'));
  }
  if (!account.seller_name) throw problem(403, 'Create a seller profile first');
  if(['markets','update-market','categories'].includes(route))throw problem(403,'Markets and categories are managed by Adega.');
  if (route === 'listings') {
    const listing = body.id === undefined ? null : id(body.id);
    // A lost response can be retried with the same per-item ID without publishing a second listing.
    const published = async () => {
      const [previous] = await sql`SELECT id,version FROM adega.listings
        WHERE id=${listing} AND seller_id=${account.id} AND status<>'draft' AND archived_from IS DISTINCT FROM 'draft'`;
      return previous;
    };
    if (listing) {
      const previous = await published();
      if (previous) return result(previous);
    }
    const p = listingInput(body);
    await requireApprovedPlacement(sql,p.market,p.category,p.wine,true);
    const tags = listingTags(body.tags ?? []);
    await quota(sql, 'listing:create:' + account.id, 30, 3600);
    const [row] = await sql`INSERT INTO adega.listings
      (id,seller_id,market_id,category_id,title,description,price,currency,condition,tags,country,city,pickup_area,shipping,wine)
      SELECT coalesce(${listing}::uuid,gen_random_uuid()),${account.id},m.id,c.id,${p.title},${p.description},
        ${p.price},${p.currency},${p.condition},${tags}::jsonb,${p.country},${p.city},${p.pickupArea},${p.shipping},${JSON.stringify(p.wine)}::jsonb
      FROM adega.markets m JOIN adega.categories c ON c.market_id=m.id
      WHERE m.id=${p.market} AND m.approved AND c.id=${p.category}
      ON CONFLICT (id) DO NOTHING
      RETURNING id,version`;
    if (row) return result(row, 201);
    const previous = listing && await published();
    if (previous) return result(previous);
    throw problem(409,'Listing changed or is unavailable. Refresh and try again.');
  }
  if (route === 'create-draft') {
    const listing=id(body.id);
    await quota(sql,'listing:create:'+account.id,30,3600);
    await sql`INSERT INTO adega.listings (id,seller_id,status) VALUES (${listing},${account.id},'draft')
      ON CONFLICT(id) DO NOTHING`;
    const [row]=await sql`SELECT id,version FROM adega.listings
      WHERE id=${listing} AND seller_id=${account.id} AND status='draft'`;
    if(!row)throw problem(409,'Listing changed or is unavailable. Refresh and try again.');
    return result(row,201);
  }
  const listing=id(body.id);
  if (!Number.isSafeInteger(body.version)||body.version<1||body.version>=2147483647) throw problem(400,'Invalid listing update');
  await quota(sql,'listing:update:'+account.id,60,3600);
  if(route==='delete-draft'){
    const [row]=await sql`SELECT adega.delete_listing_draft(${listing},${account.id},${body.version}) AS deleted`;
    if(!row?.deleted)throw problem(409,'Listing changed or is unavailable. Refresh and try again.');
    return result({id:listing});
  }
  if(route==='listing-state'){
    if(!['pause','resume','sold','archive','restore'].includes(body.action))throw problem(400,'Choose a valid listing action');
    const [row]=await sql`UPDATE adega.listings SET
      archived_from=CASE WHEN ${body.action}='archive' THEN status ELSE NULL END,
      status=CASE ${body.action} WHEN 'pause' THEN 'paused' WHEN 'resume' THEN 'active' WHEN 'sold' THEN 'sold'
        WHEN 'archive' THEN 'archived' WHEN 'restore' THEN CASE WHEN archived_from='active' THEN 'paused' ELSE archived_from END END,
      version=version+1,updated_at=now()
      WHERE id=${listing} AND seller_id=${account.id} AND version=${body.version}
        AND (${body.action}::text<>'resume' OR EXISTS (SELECT FROM adega.markets m WHERE m.id=adega.listings.market_id AND m.approved))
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
    currency:body.currency||null,condition:body.condition||null,wine:wineInput(body.wine,true),
    market:body.market?id(body.market):null,category:body.category?id(body.category):null,
    pickupArea:optionalText(body.pickup_area,120),shipping:body.shipping===true,...locationInput(body.country,body.city)
  }:listingInput(body);
  if(draft){
    const price = p.price===null ? null : normalizePrice(p.price,p.currency||'EUR');
    if((p.price!==null&&price===null)||(p.currency&&currencyPrecision(p.currency)===null)||
      (p.condition&&!conditions.includes(p.condition)))throw problem(400,'Check the listing details');
    p.price=price;
  }
  if(p.market)await requireApprovedPlacement(sql,p.market,p.category,p.wine,!draft);
  const photos=body.photos===undefined?null:listingPhotos(body.photos);
  const photoJson=photos===null?null:JSON.stringify(photos);
  const tags=body.tags===undefined?null:listingTags(body.tags);
  const [row]=await sql`WITH owned AS MATERIALIZED (
    SELECT id FROM adega.listings WHERE id=${listing} AND seller_id=${account.id} AND version=${body.version}
      AND pending_flag IS NULL AND (CASE WHEN ${draft||publish} THEN status='draft' ELSE status IN ('active','paused') END) FOR UPDATE
  )
  UPDATE adega.listings AS l SET market_id=${p.market},category_id=${p.category},title=${p.title},
    description=${p.description},price=${p.price},currency=${p.currency},condition=${p.condition},
    pickup_area=CASE WHEN ${Object.hasOwn(body,'pickup_area')} THEN ${p.pickupArea} ELSE l.pickup_area END,
    country=CASE WHEN ${Object.hasOwn(body,'country')} THEN ${p.country} ELSE l.country END,
    city=CASE WHEN ${Object.hasOwn(body,'country')||Object.hasOwn(body,'city')} THEN ${p.city} ELSE l.city END,
    shipping=CASE WHEN ${Object.hasOwn(body,'shipping')} THEN ${p.shipping} ELSE l.shipping END,photos=coalesce(${photoJson}::jsonb,l.photos),
    tags=coalesce(${tags}::jsonb,l.tags),
    wine=CASE WHEN ${Object.hasOwn(body,'wine')} THEN ${JSON.stringify(p.wine)}::jsonb ELSE l.wine END,
    status=coalesce(${publish?'active':draft?'draft':body.status??null},l.status),version=l.version+1,updated_at=now()
  FROM owned WHERE l.id=owned.id AND (${p.market}::uuid IS NULL OR EXISTS (
    SELECT FROM adega.markets m WHERE m.id=${p.market} AND m.approved)) AND
    (${p.category}::uuid IS NULL OR EXISTS (SELECT FROM adega.categories c WHERE c.id=${p.category} AND c.market_id=${p.market}))
    AND NOT EXISTS (SELECT FROM jsonb_array_elements(coalesce(${photoJson}::jsonb,'[]')) photo
      WHERE NOT EXISTS (SELECT FROM adega.listing_images i WHERE i.listing_id=l.id
        AND i.id=(photo->>'id')::uuid AND i.state='ready'))
  RETURNING l.id,l.version,l.status`;
  if (!row) throw problem(409, 'Listing changed or is unavailable. Refresh and try again.');
  if(row.status==='active'&&pinPhotos) await pinPhotos(row.id,account.id,row.version).catch(() => {});
  return result(row);
}
