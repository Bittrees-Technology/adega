export function listingPath(id) {
  return '/listings/' + encodeURIComponent(id);
}

export function marketPath(slug) {
  return '/markets/' + encodeURIComponent(slug);
}

export function publicRoute({pathname, search}) {
  const query = new URLSearchParams(search);
  const listing = /^\/listings\/([^/]+)\/?$/.exec(pathname);
  const market = /^\/markets\/([^/]+)\/?$/.exec(pathname);
  return {
    listing: listing?.[1] ?? (pathname === '/' ? query.get('listing') : null),
    market: market?.[1] ?? (pathname === '/' ? query.get('market') : null)
  };
}
