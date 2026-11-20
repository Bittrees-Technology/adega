import {languages} from './languages.mjs';

export const tagLocales = Object.freeze(Object.keys(languages));
export const maxListingTags = 5;
export const maxTagLength = 40;

export function listingTagLabel(tag,locale) {
  return tag.translations?.[locale]?.trim() || tag.label.trim();
}
