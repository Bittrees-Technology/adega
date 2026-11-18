import {uuid} from './identifiers.mjs';
import {listingPath,vendorPath} from './public-routes.mjs';

export const reportPath = '/report';
export const moderationPath = '/moderation';

export function reportLink(kind, id) {
  return reportPath + '?' + new URLSearchParams({[kind]:id});
}

export function reportTarget(value, origin) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  const url = URL.parse(value.trim(), origin);
  if (!url || url.origin !== origin || url.username || url.password) return null;
  const match = /^\/(listings|vendors)\/([^/]+)\/?$/.exec(url.pathname);
  if (!match || !uuid(match[2])) return null;
  return {kind:match[1] === 'listings' ? 'listing' : 'vendor', id:match[2].toLowerCase()};
}

export function reportedPath(kind, id) {
  return kind === 'listing' ? listingPath(id) : vendorPath(id);
}
