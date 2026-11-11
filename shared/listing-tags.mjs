import {categoryTemplates} from './category-templates.mjs';

export const tagLocales = Object.keys(categoryTemplates.electronics);
export const maxListingTags = 5;
export const maxTagLength = 40;

export function listingTagLabel(tag,locale) {
  return tag.translations?.[locale]?.trim() || tag.label.trim();
}
