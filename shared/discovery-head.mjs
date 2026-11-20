import {photoUrl} from './listing-media.mjs';
import {homeLanguagePath, listingPath, marketPath, originsPath, vendorPath, vendorPhotoPath, wineCountryPath} from './public-routes.mjs';
import {countryName,wineOriginLabel} from './market-directory.mjs';
import {fiatCurrencies} from './currencies.mjs';
import {languages} from './languages.mjs';
import {wineBlends,wineGrapeNames} from './wine-varieties.mjs';

export const canonicalOrigin = 'https://adega.bittrees.org';
export const absolute = path => new URL(path, canonicalOrigin).href;
const schema = {'@context':'https://schema.org'};
const conditions = {sealed:'NewCondition', 'label-wear':'NewCondition', 'original-case':'NewCondition'};
const socialCard = {url:absolute('/social-preview.png'), alt:'Adega · A world of wine', width:1200, height:630};

function summary(value) {
  const characters = Array.from(value.replace(/\s+/g, ' ').trim());
  return characters.length > 160 ? characters.slice(0, 157).join('').trimEnd() + '…' : characters.join('');
}

function breadcrumbs(...sections) {
  return {...schema, '@type':'BreadcrumbList', itemListElement:[['Adega','/'], ...sections]
    .map(([name,path], index) => ({'@type':'ListItem', position:index+1, name, item:absolute(path)}))};
}

export function browseMetadata(market, locale = 'en', t = text=>text) {
  const name = market?.name || t('Wine marketplace');
  const description = market?.description || (market ? 'Browse wine from ' + name + ' on Adega.' :
    t('Browse wines by country, region, grape and vintage. List bottles and contact sellers directly on Adega.'));
  const path = market ? marketPath(market.slug) : homeLanguagePath(locale);
  const canonical = absolute(path);
  return {title:market ? name + ' | Adega' : 'Adega | ' + name, text:summary(description), canonical,
    structured:{...schema, '@type':market ? 'CollectionPage' : 'WebSite', name:market ? name : 'Adega', description, url:canonical},
    breadcrumbs:market ? breadcrumbs([name,path]) : undefined,
    alternates:market ? undefined : [...Object.keys(languages).map(lang=>[lang,homeLanguagePath(lang)]),['x-default','/']],
    hero:!market};
}

export function originsMetadata() {
  const title = 'Wine Origins';
  const text = 'Browse wine-producing countries and regions on Adega. Find listings by origin and contact sellers directly.';
  const canonical = absolute(originsPath);
  return {title:title + ' | Adega',text,canonical,breadcrumbs:breadcrumbs([title,originsPath]),
    structured:{...schema,'@type':'CollectionPage',name:title,description:text,url:canonical}};
}

export function countryMetadata(code) {
  const country = countryName(code);
  const path = wineCountryPath(code);
  const canonical = absolute(path);
  const description = 'Explore wines from ' + country + ' by region, type, vintage and grape on Adega.';
  return {title:'Wines from ' + country + ' | Adega',text:description,canonical,
    structured:{...schema,'@type':'CollectionPage',name:'Wines from '+country,description,url:canonical},
    breadcrumbs:breadcrumbs([country,path])};
}

export function listingMetadata(item) {
  const path = listingPath(item.id);
  const canonical = absolute(path);
  const images = item.photos.map(photo => absolute(photoUrl(photo,'detail')));
  const wine = item.wine;
  const details = [
    ['Wine origin',wineOriginLabel(item)], ['Vintage',wine?.vintage==='nv' ? 'Non-vintage' : wine?.vintage],
    ['Grape varieties',wineGrapeNames(wine)], ['Blend',wineBlends[wine?.blend]], ['Appellation',wine?.appellation]
  ].filter(([,value])=>value).map(([name,value])=>({'@type':'PropertyValue',name,value}));
  const offer = {'@type':'Offer', url:canonical, price:item.price, priceCurrency:item.currency,
    availability:'https://schema.org/InStock', itemCondition:'https://schema.org/' + conditions[item.condition]};
  const structured = fiatCurrencies.includes(item.currency) ?
    {...schema,'@type':'Product',name:item.title,description:item.description,category:item.category,
      brand:item.wine?.producer ? {'@type':'Brand',name:item.wine.producer} : undefined,
      url:canonical,image:images.length ? images : undefined,offers:offer,additionalProperty:details} :
    {...schema,'@type':'WebPage',name:item.title,description:item.description,url:canonical};
  return {title:item.title + ' | Adega', text:summary(item.description), canonical, structured,
    breadcrumbs:breadcrumbs([item.market,marketPath(item.market_slug)],[item.title,path]),
    image:images[0] ? {url:images[0],alt:item.photos[0].alt || item.title} : undefined};
}

export function vendorMetadata(profile) {
  const path = vendorPath(profile.id);
  return {title:profile.name + ' | Adega', text:profile.bio ? summary(profile.bio) : 'Listings by ' + profile.name + ' on Adega.',
    canonical:absolute(path), breadcrumbs:breadcrumbs([profile.name,path]),
    image:profile.photo_id ? {url:absolute(vendorPhotoPath(profile.photo_id)),alt:profile.name} : undefined};
}

export function discoveryHead({title, text, canonical, structured, breadcrumbs, image, indexable = true, alternates, hero}) {
  const name = (key, content) => ['meta', {name:key, content}];
  const property = (key, content) => ['meta', {property:key, content}];
  const entries = [['title', {}, title]];
  if (text) entries.push(name('description', text));
  if (!canonical) return [...entries, name('robots', 'noindex')];
  const preview = image || socialCard;
  entries.push(['link', {rel:'canonical',href:canonical}], name('robots', indexable ? 'max-image-preview:large' : 'noindex,follow'),
    property('og:site_name', 'Adega'), property('og:title', title), property('og:description', text),
    property('og:url', canonical), property('og:type', structured?.['@type']==='Product' ? 'product' : 'website'),
    property('og:image', preview.url), property('og:image:alt', preview.alt),
    name('twitter:card', 'summary_large_image'), name('twitter:image', preview.url), name('twitter:image:alt', preview.alt));
  if (preview.width) entries.push(property('og:image:width', preview.width), property('og:image:height', preview.height));
  if (indexable && alternates) for (const [hreflang,path] of alternates) {
    entries.push(['link',{rel:'alternate',hreflang,href:absolute(path)}]);
  }
  if (hero) entries.push(
    ['link',{rel:'preload',as:'image',media:'(max-width: 48rem)',href:'/douro-valley-mobile.webp'}],
    ['link',{rel:'preload',as:'image',media:'(width > 48rem)',href:'/douro-valley.webp'}]);
  for (const data of [structured, breadcrumbs]) {
    if (data) entries.push(['script', {type:'application/ld+json'}, JSON.stringify(data).replace(/</g, '\\u003c')]);
  }
  return entries;
}
