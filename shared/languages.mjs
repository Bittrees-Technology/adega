export const languages = Object.freeze({
  en: 'English',
  'pt-PT': 'Português',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  'zh-CN': '简体中文',
  // Added in descending order of 2025 wine consumption in their main markets (OIV).
  it: 'Italiano',
  ru: 'Русский',
  ro: 'Română'
});

export function requestedLocale(search) {
  const locale = new URLSearchParams(search).get('lang');
  return Object.hasOwn(languages, locale) ? locale : null;
}
