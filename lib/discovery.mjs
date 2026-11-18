import {privacyPath,privacyTitle,privacyIntro,privacySections} from '../shared/privacy.mjs';
import {termsPath,termsTitle,termsIntro,termsSections,termsContactUrl} from '../shared/terms.mjs';
import {moderationPath,reportLink,reportPath} from '../shared/report-routes.mjs';
import {publicCatalog} from './catalog.mjs';
import {uuid} from './security.mjs';
import {ipfsPhotoUrl, photoUrl} from '../shared/listing-media.mjs';
import {listingPath, marketPath, publicRoute, vendorPath, vendorPhotoPath} from '../shared/public-routes.mjs';
import {currencySymbol,fiatCurrencies} from '../shared/currencies.mjs';

export const canonicalOrigin = 'https://kioski.bittrees.org';
const description = 'Browse goods by market and location, list items, and message sellers privately on Kioski.';
const absolute = path => new URL(path, canonicalOrigin).href;
const socialCard = {url:absolute('/social-preview.png'), alt:'Kioski · Marketplace for goods', width:1200, height:630};
const escape = value => String(value).replace(/[&<>"']/g, character =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[character]));
const jsonLd = value => JSON.stringify(value).replace(/</g, '\\u003c');
const summary = value => {
  const clean = value.replace(/\s+/g, ' ').trim();
  const characters = Array.from(clean);
  return characters.length > 160 ? characters.slice(0, 157).join('').trimEnd() + '…' : clean;
};
const validSlug = value => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 48;
const schema = {'@context': 'https://schema.org'};
const sitemapLimit = 5000;
const conditions = {new:'NewCondition', used:'UsedCondition', refurbished:'RefurbishedCondition'};

function response(body, type, status = 200, noindex = false) {
  const headers = {'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store'};
  if (noindex) headers['X-Robots-Tag'] = 'noindex';
  return new Response(body, {status, headers});
}

function html(template, {title, text, canonical, body = '', structured, breadcrumbs, image, status = 200}) {
  const preview = canonical && (image || socialCard);
  const head = [
    '<title>' + escape(title) + '</title>',
    text && '<meta name="description" content="' + escape(text) + '">',
    canonical && '<link rel="canonical" href="' + escape(canonical) + '">',
    canonical && '<meta name="robots" content="max-image-preview:large">',
    canonical && '<meta property="og:site_name" content="Kioski">',
    canonical && '<meta property="og:title" content="' + escape(title) + '">',
    canonical && '<meta property="og:description" content="' + escape(text) + '">',
    canonical && '<meta property="og:url" content="' + escape(canonical) + '">',
    canonical && '<meta property="og:type" content="' + (structured?.['@type'] === 'Product' ? 'product' : 'website') + '">',
    preview && '<meta property="og:image" content="' + escape(preview.url) + '">',
    preview?.width && '<meta property="og:image:width" content="' + preview.width + '">',
    preview?.height && '<meta property="og:image:height" content="' + preview.height + '">',
    preview && '<meta property="og:image:alt" content="' + escape(preview.alt) + '">',
    preview && '<meta name="twitter:card" content="summary_large_image">',
    preview && '<meta name="twitter:image" content="' + escape(preview.url) + '">',
    preview && '<meta name="twitter:image:alt" content="' + escape(preview.alt) + '">',
    structured && '<script type="application/ld+json">' + jsonLd(structured) + '</script>',
    breadcrumbs && '<script type="application/ld+json">' + jsonLd(breadcrumbs) + '</script>'
  ].filter(Boolean).join('\n    ');
  const document = template
    .replace(/<!-- discovery:head -->[\s\S]*?<!-- \/discovery:head -->/, () => head)
    .replace(/<!-- discovery:body -->[\s\S]*?<!-- \/discovery:body -->/, () => body);
  return response(document, 'text/html', status, !canonical);
}

function breadcrumbList(...sections) {
  return {...schema,'@type':'BreadcrumbList',itemListElement:[['Kioski','/'],...sections]
    .map(([name,path], index) => ({'@type':'ListItem',position:index+1,name,item:absolute(path)}))};
}

function page(title, content) {
  return '<header class="masthead"><div class="masthead-inner"><a class="wordmark" href="/">' +
    '<img src="/favicon.svg" width="24" height="24" alt="">Kioski</a></div></header>' +
    '<main><section class="panel"><h1>' + escape(title) + '</h1>' + content + '</section></main>';
}

function links(title, items, href, label) {
  if (!items.length) return '';
  return '<h2>' + title + '</h2><ul>' +
    items.map(item => '<li><a href="' + href(item) + '">' + escape(label(item)) + '</a></li>').join('') +
    '</ul>';
}

function listingPage(template, item) {
  const canonical = absolute(listingPath(item.id));
  const images = item.photos.map(photo => absolute(ipfsPhotoUrl(photo,'detail') || photoUrl(photo)));
  const offer = {'@type':'Offer', url:canonical, price:item.price, priceCurrency:item.currency,
    availability:'https://schema.org/InStock', itemCondition:'https://schema.org/' + conditions[item.condition]};
  const structured = fiatCurrencies.includes(item.currency) ?
    {...schema,'@type':'Product',name:item.title,description:item.description,category:item.category,
      url:canonical,image:images.length ? images : undefined,offers:offer} :
    {...schema,'@type':'WebPage',name:item.title,description:item.description,url:canonical};
  const seller = item.vendor_id ? '<a href="' + vendorPath(item.vendor_id) + '">' +
    escape(item.seller_name) + '</a>' : escape(item.seller_name);
  const body = page(item.title,
    '<p><a href="' + marketPath(item.market_slug) + '">' + escape(item.market) + '</a> / ' + escape(item.category) + '</p>' +
    '<p class="description">' + escape(item.description) + '</p>' + '<p>Listed by ' + seller + '</p>' +
    (images[0] ? '<img class="photo-detail" src="' + escape(images[0]) + '" alt="' + escape(item.photos[0].alt || item.title) + '">' : '') +
    '<p><strong>' + escape(item.price + ' ' + currencySymbol(item.currency)) + '</strong> · ' + escape(item.condition) + '</p>' +
    (item.pickup_area ? '<p>Pickup: ' + escape(item.pickup_area) + '</p>' : '') +
    (item.shipping ? '<p>Shipping available</p>' : '') +
    '<p><a href="' + reportLink('listing', item.id) + '">Report this listing</a></p>');
  return html(template, {title:item.title + ' | Kioski', text:summary(item.description), canonical, body, structured,
    breadcrumbs:breadcrumbList([item.market,marketPath(item.market_slug)],[item.title,listingPath(item.id)]),
    image:images[0] ? {url:images[0],alt:item.photos[0].alt || item.title} : undefined});
}

async function catalog(sql, route, query = {}) {
  const result = await publicCatalog(sql, route, new URLSearchParams(query));
  return result.json();
}

async function browsePage(sql, template, market) {
  const [listings, markets] = await Promise.all([
    market?catalog(sql,'listings',{market:market.id}):Promise.resolve({items:[]}),
    market ? Promise.resolve(null) : catalog(sql, 'markets')
  ]);
  const title = market?.name || 'Marketplace for goods';
  const text = market?.description || (market ? 'Browse goods for sale in ' + market.name + ' on Kioski.' : description);
  const canonical = absolute(market ? marketPath(market.slug) : '/');
  const body = page(title, '<p>' + escape(text) + '</p>' +
    (markets ? links('Markets', markets.items, item => marketPath(item.slug), item => item.name) : '') +
    (market&&listings.items.length ? links('Listings', listings.items, item => listingPath(item.id), item => item.title) :
      market?'<p>No listings here yet.</p>':''));
  const structured = market ?
    {...schema,'@type':'CollectionPage',name:market.name,description:text,url:canonical} :
    {...schema,'@type':'WebSite',name:'Kioski',description:text,url:canonical};
  return html(template, {title:market ? title + ' | Kioski' : 'Kioski | ' + title,
    text:summary(text), canonical, body, structured,
    breadcrumbs:market ? breadcrumbList([title,marketPath(market.slug)]) : undefined});
}

function xml(root, body) {
  return response('<?xml version="1.0" encoding="UTF-8"?>\n<' + root +
    ' xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + body + '</' + root + '>\n', 'application/xml');
}

function urls(paths) {
  return xml('urlset', paths.map(path => '<url><loc>' + escape(absolute(path)) + '</loc></url>').join(''));
}

async function sitemapPaths(sql, type, offset) {
  if (type === 'markets') {
    const rows = await sql`SELECT slug FROM kioski.markets WHERE approved ORDER BY slug LIMIT ${sitemapLimit} OFFSET ${offset}`;
    return rows.map(row => marketPath(row.slug));
  }
  if (type === 'vendors') {
    const rows = await sql`SELECT DISTINCT a.vendor_id FROM kioski.accounts a
      JOIN kioski.listings l ON l.seller_id=a.id JOIN kioski.markets m ON m.id=l.market_id
      WHERE a.seller_name IS NOT NULL AND a.vendor_id IS NOT NULL
        AND l.status='active' AND NOT l.moderated AND m.approved
      ORDER BY a.vendor_id LIMIT ${sitemapLimit} OFFSET ${offset}`;
    return rows.map(row => vendorPath(row.vendor_id));
  }
  const rows = await sql`SELECT l.id FROM kioski.listings l JOIN kioski.markets m ON m.id=l.market_id WHERE l.status='active' AND NOT l.moderated AND m.approved
    ORDER BY l.position DESC LIMIT ${sitemapLimit} OFFSET ${offset}`;
  return rows.map(row => listingPath(row.id));
}

async function sitemap(sql, pathname) {
  if (pathname !== '/sitemap.xml') {
    const part = /^\/sitemaps\/(markets|listings|vendors)-([1-9][0-9]{0,5})\.xml$/.exec(pathname);
    if (!part) return response('Sitemap unavailable', 'text/plain', 404, true);
    const offset = (Number(part[2]) - 1) * sitemapLimit;
    const paths = await sitemapPaths(sql, part[1], offset);
    if (part[1] === 'markets' && offset === 0) paths.unshift('/', termsPath, privacyPath);
    return paths.length ? urls(paths) : response('Sitemap unavailable', 'text/plain', 404, true);
  }
  const [counts] = await sql`SELECT
    (SELECT count(*) FROM kioski.markets WHERE approved) AS markets,
    count(*) AS listings,
    count(DISTINCT a.vendor_id) FILTER (WHERE a.seller_name IS NOT NULL) AS vendors
    FROM kioski.listings l JOIN kioski.markets m ON m.id=l.market_id
    LEFT JOIN kioski.accounts a ON a.id=l.seller_id
    WHERE l.status='active' AND NOT l.moderated AND m.approved`;
  const types = ['markets','listings','vendors'];
  if (types.reduce((total,type) => total + Number(counts[type]), 3) <= sitemapLimit) {
    const groups = await Promise.all(types.map(type => Number(counts[type]) ? sitemapPaths(sql,type,0) : []));
    return urls(['/', termsPath, privacyPath, ...groups.flat()]);
  }
  const locations = [];
  for (const type of types) {
    const pages = Math.max(type === 'markets' ? 1 : 0, Math.ceil(Number(counts[type]) / sitemapLimit));
    for (let index = 1; index <= pages; index++) {
      locations.push('<sitemap><loc>' + absolute('/sitemaps/' + type + '-' + index + '.xml') + '</loc></sitemap>');
    }
  }
  return xml('sitemapindex', locations.join(''));
}

export async function discovery(sql, url, loadTemplate) {
  try {
    if (url.pathname === '/sitemap.xml' || url.pathname.startsWith('/sitemaps/')) {
      return await sitemap(sql, url.pathname);
    }
    const template = await loadTemplate();
    if (url.pathname === termsPath || url.pathname === privacyPath) {
      const privacy = url.pathname === privacyPath;
      const [title,intro,sections,relatedPath,relatedTitle] = privacy ?
        [privacyTitle,privacyIntro,privacySections,termsPath,termsTitle] :
        [termsTitle,termsIntro,termsSections,privacyPath,privacyTitle];
      const content = sections.map(({id,title,paragraphs}) =>
        '<section id="' + id + '" class="subsection"><h2>' + escape(title) + '</h2>' +
        paragraphs.map(text => '<p>' + escape(text) + '</p>').join('') + '</section>').join('');
      return html(template,{title:title+' | Kioski',text:intro,canonical:absolute(url.pathname),
        body:page(title,'<p>'+escape(intro)+'</p>'+content+
          '<p><a href="'+termsContactUrl+'">Contact Bittrees</a> for '+(privacy ?
            'privacy questions or to request access, correction, or deletion.' : 'questions or legal notices.')+'</p>'+
          (!privacy ? '<p><a href="'+reportPath+'">Report a listing or seller</a></p>' : '')+
          '<p><a href="'+relatedPath+'">'+escape(relatedTitle)+'</a></p>')});
    }
    if (url.pathname === reportPath) return html(template, {title:'Report a listing or seller | Kioski'});
    if ([moderationPath, moderationPath + '/'].includes(url.pathname)) return html(template, {title:'Moderation | Kioski'});
    if (url.pathname === '/' && (url.searchParams.has('saved') || url.searchParams.has('cart') || url.searchParams.has('thread') ||
        url.searchParams.has('inbox') || url.searchParams.has('seller') || ['appearance','agent-access'].includes(url.searchParams.get('settings')))) {
      return html(template, {title:'Kioski'});
    }
    const {listing, market, vendor} = publicRoute(url);
    if (vendor !== null && uuid(vendor)) {
      const address = vendorPath(vendor.toLowerCase());
      if (url.pathname !== address) return Response.redirect(absolute(address), 308);
      const [profile,listings] = await Promise.all([catalog(sql,'vendor',{id:vendor}),catalog(sql,'listings',{vendor})]);
      return html(template,{title:profile.name+' | Kioski',text:profile.bio ? summary(profile.bio) : 'Listings by '+profile.name+' on Kioski.',
        canonical:absolute(address),breadcrumbs:breadcrumbList([profile.name,address]),
        image:profile.photo_id ? {url:absolute(vendorPhotoPath(profile.photo_id)),alt:profile.name} : undefined,
        body:page(profile.name,(profile.photo_id ? '<img class="vendor-photo" alt="" width="96" height="96" src="'+vendorPhotoPath(profile.photo_id)+'">' : '') + (profile.bio ?
          '<p class="description">'+escape(profile.bio)+'</p>' : '') +
          (profile.website ? '<p><a href="'+escape(profile.website)+'" rel="noreferrer nofollow ugc">Visit website</a></p>' : '') +
          '<p><a href="'+reportLink('vendor',profile.id)+'">Report this seller</a></p>' +
          links('Vendor listings',listings.items,item=>listingPath(item.id),item=>item.title))});
    }
    if (listing !== null && uuid(listing)) {
      const address = listingPath(listing.toLowerCase());
      if (url.pathname !== address) return Response.redirect(absolute(address), 308);
      return listingPage(template, await catalog(sql, 'listing', {id:listing}));
    }
    if (listing === null && market !== null && validSlug(market)) {
      const address = marketPath(market);
      if (url.pathname !== address) return Response.redirect(absolute(address), 308);
      const selectedMarket = await catalog(sql,'market',{slug:market});
      if (selectedMarket.approved) return await browsePage(sql, template, selectedMarket);
    }
    if (url.pathname === '/' && listing === null && market === null) return await browsePage(sql, template);
    throw Object.assign(new Error('Unavailable'), {status:404});
  } catch (error) {
    const status = error.status === 404 ? 404 : 503;
    if (status === 503) {
      const unavailable = response('Discovery is temporarily unavailable. Try again shortly.', 'text/plain', status);
      unavailable.headers.set('Retry-After', '60');
      return unavailable;
    }
    const title = 'Page unavailable';
    return html(await loadTemplate(), {title:title + ' | Kioski', status,
      body:page(title, '<p><a href="/">Browse Kioski</a></p>')});
  }
}
