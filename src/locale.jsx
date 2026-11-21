import React, {createContext, useContext, useEffect, useState} from 'react';
import {translate} from './translations.mjs';
import {isFooterDestination} from '../shared/footer-links.mjs';
import {languages, requestedLocale} from '../shared/languages.mjs';
import {isMarketHome} from '../shared/public-routes.mjs';

const Locale = createContext(null);
const preference = 'adega-language';
const usesLocaleInUrl = url => isMarketHome(url) || isFooterDestination(url.pathname);

export function LocaleProvider({children}) {
  const [locale, setLocale] = useState(() => {
    const requested = usesLocaleInUrl(location) && requestedLocale(location.search);
    if (requested) return requested;
    try {
      const saved = localStorage.getItem(preference);
      return Object.hasOwn(languages, saved) ? saved : 'en';
    } catch {
      return 'en';
    }
  });
  const t = text => translate(locale, text);
  useEffect(() => {
    document.documentElement.lang = locale;
    try { localStorage.setItem(preference, locale); } catch { /* The current tab can still switch. */ }
    if (usesLocaleInUrl(location)) {
      const url = new URL(location.href);
      if (locale === 'en') url.searchParams.delete('lang');
      else url.searchParams.set('lang',locale);
      if (url.href !== location.href) history.replaceState(history.state,'',url);
    }
  }, [locale]);
  useEffect(() => {
    const restore = () => {
      if (usesLocaleInUrl(location)) setLocale(requestedLocale(location.search) || 'en');
    };
    window.addEventListener('popstate',restore);
    return () => window.removeEventListener('popstate',restore);
  }, []);
  return <Locale.Provider value={{locale, setLocale, t}}>{children}</Locale.Provider>;
}

export function useLocale() {
  return useContext(Locale);
}

export function LanguageOptions({onChange}) {
  const {locale, setLocale} = useLocale();
  return Object.entries(languages).map(([key, label]) =>
    <button key={key} type="button" lang={key} aria-pressed={locale===key} onClick={()=>{
      setLocale(key);
      onChange();
    }}>{label}</button>
  );
}
