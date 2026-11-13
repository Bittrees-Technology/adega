import React, {createContext, useContext, useEffect, useState} from 'react';
import {languages, translate} from './translations.mjs';

const Locale = createContext(null);
const preference = 'kioski-language';

export function LocaleProvider({children}) {
  const [locale, setLocale] = useState(() => {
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
    document.title = t('Kioski · Marketplace for goods');
    document.querySelector('meta[name="description"]')?.setAttribute('content',
      t('Explore Kioski markets, list goods for sale, and contact sellers privately.'));
    try { localStorage.setItem(preference, locale); } catch { /* The current tab can still switch. */ }
  }, [locale]);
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
