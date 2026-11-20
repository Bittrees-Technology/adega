import {languages} from './languages.mjs';

export const originsPath = '/origins';
export const catalogFilters = ['origin_country','region','q','template','vintage','grape','variety','blend','sweetness'];

export function isFilteredCatalog(search) {
  const query = new URLSearchParams(search);
  return [...catalogFilters,'country','city'].some(key=>Boolean(query.get(key)));
}

export function isPrivateHome(url) {
  const query = new URLSearchParams(url.search);
  return url.pathname === '/' && (['saved','cart','thread','inbox','seller'].some(key=>query.has(key)) ||
    ['appearance','agent-access'].includes(query.get('settings')));
}

export function isMarketHome(url) {
  const query = new URLSearchParams(url.search);
  return url.pathname === '/' && !isPrivateHome(url) && !query.has('listing') && !query.has('market');
}

export function requestedHomeLocale(url) {
  if (!isMarketHome(url)) return null;
  const locale = new URLSearchParams(url.search).get('lang');
  return Object.hasOwn(languages, locale) ? locale : null;
}

export function homeLanguagePath(locale) {
  return locale === 'en' ? '/' : '/?lang=' + encodeURIComponent(locale);
}

export function listingPath(id) {
  return '/listings/' + encodeURIComponent(id);
}

export function marketPath(slug) {
  return '/markets/' + encodeURIComponent(slug);
}

export function wineCountryPath(code) {
  return '/countries/' + encodeURIComponent(code.toLowerCase());
}

export function vendorPath(id) {
  return '/vendors/' + encodeURIComponent(id);
}

export function vendorPhotoPath(id) {
  return '/api/vendor-photo?id=' + encodeURIComponent(id);
}

export function publicRoute({pathname, search}) {
  const query = new URLSearchParams(search);
  const listing = /^\/listings\/([^/]+)\/?$/.exec(pathname);
  const market = /^\/markets\/([^/]+)\/?$/.exec(pathname);
  return {
    wineCountry: /^\/countries\/([a-z]{2})\/?$/i.exec(pathname)?.[1]?.toUpperCase() ?? null,
    vendor: /^\/vendors\/([^/]+)\/?$/.exec(pathname)?.[1] ?? null,
    listing: listing?.[1] ?? (pathname === '/' ? query.get('listing') : null),
    market: market?.[1] ?? (pathname === '/' ? query.get('market') : null)
  };
}
