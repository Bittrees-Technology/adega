export const tagLocales = Object.freeze(['en','pt-PT','es','fr','de','zh-CN']);
export const maxListingTags = 5;
export const maxTagLength = 40;

export function listingTagLabel(tag,locale) {
  return tag.translations?.[locale]?.trim() || tag.label.trim();
}
