import React, {createContext, useContext, useEffect, useState} from 'react';
import {portuguese} from './portuguese.mjs';

const Locale = createContext(null);
const preference = 'kioski-language';
const languages = {en: 'English', 'pt-PT': 'Português'};

export function LocaleProvider({children}) {
  const [locale, setLocale] = useState(() => {
    try {
      return localStorage.getItem(preference) === 'pt-PT' ? 'pt-PT' : 'en';
    } catch {
      return 'en';
    }
  });
  const t = text => locale === 'pt-PT' && Object.hasOwn(portuguese, text) ? portuguese[text] : text;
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

export function LanguageSelect() {
  const {locale, setLocale, t} = useLocale();
  return <label className="language-select">
    <span>{t('Language')}</span>
    <select value={locale} onChange={event => setLocale(event.target.value)}>
      {Object.entries(languages).map(([key, label]) => <option key={key} value={key} lang={key}>{label}</option>)}
    </select>
  </label>;
}
