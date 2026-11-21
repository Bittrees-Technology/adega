import {privacyPath} from './privacy.mjs';
import {reportPath} from './report-routes.mjs';
import {termsPath} from './terms.mjs';

export const legalLinks = [
  [termsPath,'Terms'],
  [privacyPath,'Privacy']
];
export const reportLabel = 'Report a problem';
export const footerLinks = [...legalLinks,[reportPath,reportLabel]];

export function isFooterDestination(pathname) {
  return footerLinks.some(([path]) => pathname === path || pathname === path + '/');
}

export function footerHref(path, locale) {
  return locale === 'en' ? path : path + '?lang=' + encodeURIComponent(locale);
}
