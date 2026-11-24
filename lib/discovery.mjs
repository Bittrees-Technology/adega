import deploymentConfig from '../vercel.json' with {type:'json'};
import {privacyPath,privacyTitle,privacyIntro,privacySections} from '../shared/privacy.mjs';
import {termsPath,termsTitle,termsIntro,termsSections,termsContactUrl} from '../shared/terms.mjs';
import {moderationPath,reportLink,reportPath} from '../shared/report-routes.mjs';
import {footerHref,footerLinks,isFooterDestination} from '../shared/footer-links.mjs';
import {languages,requestedLocale} from '../shared/languages.mjs';
import {publicCatalog} from './catalog.mjs';
import {uuid} from './security.mjs';
import {homeLanguagePath, isFilteredCatalog, isPrivateHome, listingPath, marketPath, originsPath, publicRoute,
  requestedHomeLocale, vendorPath, vendorPhotoPath, wineCountryPath} from '../shared/public-routes.mjs';
import {wineSummary,bottleConditions} from '../shared/wine.mjs';
import {countryName, countryCodes, wineOriginLabel} from '../shared/market-directory.mjs';
import {currencySymbol} from '../shared/currencies.mjs';
import {absolute, browseMetadata, countryMetadata, discoveryHead, listingMetadata, originsMetadata, vendorMetadata} from '../shared/discovery-head.mjs';
import {translate} from '../src/translations.mjs';

export {canonicalOrigin} from '../shared/discovery-head.mjs';
const escape = value => String(value).replace(/[&<>"']/g, character =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[character]));
const validSlug = value => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 48;
const sitemapLimit = 5000;
const securityPolicy = deploymentConfig.headers
  .flatMap(rule => rule.headers)
  .find(header => header.key === 'Content-Security-Policy').value;
const collectSource = 'https://*.google-analytics.com/g/collect';
const publicAnalyticsPolicy = securityPolicy
  .replace("script-src 'self';", "script-src 'self' https://insights.bittrees.org/consent.js https://www.googletagmanager.com/gtag/;")
  .replace("style-src 'self';", "style-src 'self' https://insights.bittrees.org/consent.css;")
  .replace("connect-src 'self';", "connect-src 'self' " + collectSource + ";")
  .replace("frame-ancestors", "frame-src https://insights.bittrees.org/analytics-preferences.html; frame-ancestors")
  .replace("https://ipfs.nftfactory.org;", "https://ipfs.nftfactory.org " + collectSource + ";");

const corePaths = [...Object.keys(languages).map(homeLanguagePath),originsPath,termsPath,privacyPath];

function response(body, type, status = 200, noindex = false) {
  const headers = {'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store'};
  if (noindex) headers['X-Robots-Tag'] = 'noindex';
  return new Response(body, {status, headers});
}

function html(template, {body = '', status = 200, locale = 'en', allowAnalytics = false, ...metadata}) {
  const head = discoveryHead(metadata).map(([tag, attributes, content]) => {
    const attrs = Object.entries(attributes).map(([key,value]) => ' ' + key + '="' + escape(value) + '"').join('');
    const end = content === undefined ? '' : (tag === 'script' ? content : escape(content)) + '</' + tag + '>';
    return '<' + tag + attrs + '>' + end;
  }).join('\n    ');
  const analytics = allowAnalytics && status === 200 && metadata.canonical === absolute('/') && metadata.indexable !== false
    ? '\n    <script defer src="https://insights.bittrees.org/consent.js" data-insights-site="adega" data-google-analytics-only="true"></script>'
    : '';
  const document = template
    .replace('<html lang="en">', '<html lang="' + escape(locale) + '">')
    .replace(/<!-- discovery:head -->[\s\S]*?<!-- \/discovery:head -->/, () => head + analytics)
    .replace(/<!-- discovery:body -->[\s\S]*?<!-- \/discovery:body -->/, () => body);
  const result = response(document, 'text/html', status, !metadata.canonical || metadata.indexable === false);
  result.headers.set('Content-Security-Policy', analytics ? publicAnalyticsPolicy : securityPolicy);
  return result;
}

function masthead(home = '/') {
  return '<header class="masthead"><div class="masthead-inner"><a class="wordmark" href="' + escape(home) + '">' +
    '<img src="/favicon.svg" width="24" height="24" alt="">Adega</a></div></header>';
}

function page(title, content, home) {
  return masthead(home) + '<main><section class="panel"><h1>' + escape(title) + '</h1>' + content + '</section></main>';
}

function homePage(template, url) {
  const locale = requestedHomeLocale(url) || 'en';
  const t = text => translate(locale,text);
  const metadata = browseMetadata(null,locale,t);
  const body = masthead(homeLanguagePath(locale)) + '<main><section class="world-intro"><div class="world-intro-copy">' +
    '<h1>' + escape(t('A world of wine')) + '</h1><p>' + escape(t('Discover bottles by country, region, grape and vintage. Connect directly with sellers.')) +
    '</p></div><div class="world-intro-photo" aria-hidden="true"></div></section></main>' +
    '<footer class="site-footer"><div class="site-footer-inner"><nav class="footer-links" aria-label="' + escape(t('Footer navigation')) + '">' +
    footerLinks.map(([path,label])=>
      '<a href="'+footerHref(path,locale)+'">'+escape(t(label))+'</a>').join('') + '</nav></div></footer>';
  return html(template,{...metadata,locale,body,indexable:!isFilteredCatalog(url.search),allowAnalytics:!url.search});
}

function links(title, items, href, label) {
  if (!items.length) return '';
  return '<h2>' + title + '</h2><ul>' +
    items.map(item => '<li><a href="' + href(item) + '">' + escape(label(item)) + '</a></li>').join('') +
    '</ul>';
}

function listingPage(template, item) {
  const metadata = listingMetadata(item);
  const seller = item.vendor_id ? '<a href="' + vendorPath(item.vendor_id) + '">' +
    escape(item.seller_name) + '</a>' : escape(item.seller_name);
  const body = page(item.title,
    '<p><a href="' + marketPath(item.market_slug) + '">' + escape(wineOriginLabel(item)) + '</a> / ' + escape(item.category) + '</p>' +
    '<p>' + escape(wineSummary(item.wine,label=>label)) + '</p>' +
    '<p class="description">' + escape(item.description) + '</p>' + '<p>Listed by ' + seller + '</p>' +
    (metadata.image ? '<img class="photo-detail" src="' + escape(metadata.image.url) + '" alt="' + escape(metadata.image.alt) + '">' : '') +
    '<p><strong>' + escape(item.price + ' ' + currencySymbol(item.currency)) + '</strong> · ' + escape(bottleConditions[item.condition] || item.condition) + '</p>' +
    (item.pickup_area ? '<p>Pickup: ' + escape(item.pickup_area) + '</p>' : '') +
    (item.shipping ? '<p>Shipping available</p>' : '') +
    '<p><a href="' + reportLink('listing', item.id) + '">Report this listing</a></p>');
  return html(template, {...metadata, body});
}

async function catalog(sql, route, query = {}) {
  const result = await publicCatalog(sql, route, new URLSearchParams(query));
  return result.json();
}

async function browsePage(sql, template, market, wineCountry, filtered) {
  const [listings, directory] = await Promise.all([
    catalog(sql,'listings',market ? {market:market.id} : {origin_country:wineCountry}),
    wineCountry ? catalog(sql,'wine-regions') : Promise.resolve(null)
  ]);
  if (wineCountry && !directory.countries.includes(wineCountry)) {
    throw Object.assign(new Error('Country unavailable'),{status:404});
  }
  const metadata = wineCountry ? countryMetadata(wineCountry) : browseMetadata(market);
  const regionLinks = directory?.regions.filter(region => region.origin_country === wineCountry) || [];
  const body = page(market?.name || (wineCountry ? 'Wines from ' + countryName(wineCountry) : 'A world of wine'),
    '<p>' + escape(metadata.structured.description) + '</p>' +
    links('Wine regions',regionLinks,region=>marketPath(region.slug),region=>region.name) +
    (market?.origin_country ? '<p><a href="'+wineCountryPath(market.origin_country)+'">Browse '+escape(countryName(market.origin_country))+'</a></p>' : '') +
    (listings.items.length ? links('Wines',listings.items,item=>listingPath(item.id),item=>item.title) :
      '<p>No wines listed here yet.</p>'));
  return html(template, {...metadata, body, indexable:!filtered && listings.items.length>0});
}

async function countrySitemapPaths(sql) {
  const rows = await sql`SELECT DISTINCT coalesce(m.origin_country,l.wine->>'origin_country') AS country
    FROM adega.listings l JOIN adega.markets m ON m.id=l.market_id
    WHERE l.status='active' AND NOT l.moderated AND m.approved ORDER BY country`;
  return rows.flatMap(({country})=>country ? [wineCountryPath(country)] : []);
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
    const rows = await sql`SELECT m.slug FROM adega.markets m WHERE m.approved AND EXISTS (
      SELECT 1 FROM adega.listings l WHERE l.market_id=m.id AND l.status='active' AND NOT l.moderated
    ) ORDER BY m.slug LIMIT ${sitemapLimit} OFFSET ${offset}`;
    return rows.map(row => marketPath(row.slug));
  }
  if (type === 'vendors') {
    const rows = await sql`SELECT DISTINCT a.vendor_id FROM adega.accounts a
      JOIN adega.listings l ON l.seller_id=a.id JOIN adega.markets m ON m.id=l.market_id
      WHERE a.seller_name IS NOT NULL AND a.vendor_id IS NOT NULL
        AND l.status='active' AND NOT l.moderated AND m.approved
      ORDER BY a.vendor_id LIMIT ${sitemapLimit} OFFSET ${offset}`;
    return rows.map(row => vendorPath(row.vendor_id));
  }
  const rows = await sql`SELECT l.id FROM adega.listings l JOIN adega.markets m ON m.id=l.market_id WHERE l.status='active' AND NOT l.moderated AND m.approved
    ORDER BY l.position DESC LIMIT ${sitemapLimit} OFFSET ${offset}`;
  return rows.map(row => listingPath(row.id));
}

async function sitemap(sql, pathname) {
  if (pathname !== '/sitemap.xml') {
    const part = /^\/sitemaps\/(markets|listings|vendors)-([1-9][0-9]{0,5})\.xml$/.exec(pathname);
    if (!part) return response('Sitemap unavailable', 'text/plain', 404, true);
    const offset = (Number(part[2]) - 1) * sitemapLimit;
    const paths = await sitemapPaths(sql, part[1], offset);
    if (part[1] === 'markets' && offset === 0) paths.unshift(...corePaths,...await countrySitemapPaths(sql));
    return paths.length ? urls(paths) : response('Sitemap unavailable', 'text/plain', 404, true);
  }
  const [counts] = await sql`SELECT
    count(DISTINCT m.id) AS markets,
    count(*) AS listings,
    count(DISTINCT coalesce(m.origin_country,l.wine->>'origin_country')) AS countries,
    count(DISTINCT a.vendor_id) FILTER (WHERE a.seller_name IS NOT NULL) AS vendors
    FROM adega.listings l JOIN adega.markets m ON m.id=l.market_id
    LEFT JOIN adega.accounts a ON a.id=l.seller_id
    WHERE l.status='active' AND NOT l.moderated AND m.approved`;
  const types = ['markets','listings','vendors'];
  if (types.reduce((total,type) => total + Number(counts[type]), corePaths.length + Number(counts.countries)) <= sitemapLimit) {
    const [countries,...groups] = await Promise.all([
      Number(counts.countries) ? countrySitemapPaths(sql) : [],
      ...types.map(type => Number(counts[type]) ? sitemapPaths(sql,type,0) : [])
    ]);
    return urls([...corePaths,...countries,...groups.flat()]);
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
    if (isFooterDestination(url.pathname)) {
      const path = url.pathname.replace(/\/$/,'');
      const locale = requestedLocale(url.search) || 'en';
      const t = text=>translate(locale,text);
      const home = homeLanguagePath(locale);
      if (path === reportPath) {
        const title = t('Report a listing or seller');
        const description = t('Send a report to Adega moderators. You can report without signing in.');
        return html(template,{title:title+' | Adega',locale,body:page(title,'<p>'+escape(description)+'</p>',home)});
      }
      const privacy = path === privacyPath;
      const [title,intro,sections,relatedPath,relatedTitle] = privacy ?
        [privacyTitle,privacyIntro,privacySections,termsPath,termsTitle] :
        [termsTitle,termsIntro,termsSections,privacyPath,privacyTitle];
      const content = sections.map(({id,title,paragraphs}) =>
        '<section id="' + id + '" class="subsection"><h2>' + escape(title) + '</h2>' +
        paragraphs.map(text => '<p>' + escape(text) + '</p>').join('') + '</section>').join('');
      const languageNote = privacy ? 'The privacy notice is available in English.' : 'The terms are available in English.';
      return html(template,{title:t(title)+' | Adega',text:intro,canonical:absolute(path),locale,
        body:page(t(title),(locale!=='en' ? '<p class="muted">'+escape(t(languageNote))+'</p>' : '') +
          '<div lang="en"><p>'+escape(intro)+'</p>'+content+
          '<p><a href="'+termsContactUrl+'">Contact Bittrees</a> for '+(privacy ?
            'privacy questions or to request access, correction, or deletion.' : 'questions or legal notices.')+'</p></div>'+
          (!privacy ? '<p><a href="'+footerHref(reportPath,locale)+'">'+escape(t('Report a listing or seller'))+'</a></p>' : '')+
          '<p><a href="'+footerHref(relatedPath,locale)+'">'+escape(t(relatedTitle))+'</a></p>',home)});
    }
    if ([moderationPath, moderationPath + '/'].includes(url.pathname)) return html(template, {title:'Moderation | Adega'});
    if (isPrivateHome(url)) return html(template, {title:'Adega'});
    if (url.pathname === originsPath) {
      const directory = await catalog(sql,'wine-regions');
      const metadata = originsMetadata();
      const countries = directory.countries.toSorted((a,b)=>countryName(a).localeCompare(countryName(b),'en'));
      return html(template,{...metadata,body:page(metadata.structured.name,
        '<p>' + escape(metadata.text) + '</p>' + links('Countries',countries,wineCountryPath,countryName))});
    }
    const {listing, market, vendor, wineCountry} = publicRoute(url);
    if (wineCountry && countryCodes.includes(wineCountry)) {
      const address = wineCountryPath(wineCountry);
      if (url.pathname !== address) return Response.redirect(absolute(address),308);
      return await browsePage(sql,template,null,wineCountry,isFilteredCatalog(url.search));
    }
    if (vendor !== null && uuid(vendor)) {
      const address = vendorPath(vendor.toLowerCase());
      if (url.pathname !== address) return Response.redirect(absolute(address), 308);
      const [profile,listings] = await Promise.all([catalog(sql,'vendor',{id:vendor}),catalog(sql,'listings',{vendor})]);
      return html(template,{...vendorMetadata(profile),indexable:listings.items.length>0,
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
      if (selectedMarket.approved) return await browsePage(sql, template, selectedMarket,null,isFilteredCatalog(url.search));
    }
    if (url.pathname === '/' && listing === null && market === null) return homePage(template,url);
    throw Object.assign(new Error('Unavailable'), {status:404});
  } catch (error) {
    const status = error.status === 404 ? 404 : 503;
    if (status === 503) {
      const unavailable = response('Discovery is temporarily unavailable. Try again shortly.', 'text/plain', status);
      unavailable.headers.set('Retry-After', '60');
      return unavailable;
    }
    const title = 'Page unavailable';
    return html(await loadTemplate(), {title:title + ' | Adega', status,
      body:page(title, '<p><a href="/">Browse Adega</a></p>')});
  }
}
