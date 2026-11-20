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
