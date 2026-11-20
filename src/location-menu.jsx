import React,{useEffect,useState} from 'react';
import {LanguageOptions,useLocale} from './locale.jsx';
import {LocationFields} from './location-fields.jsx';
import {countryCodes,locationLabel} from '../shared/market-directory.mjs';

const preference = 'adega-location';

function normalizeLocation(rawCountry, rawCity) {
  const code = typeof rawCountry === 'string' ? rawCountry.toUpperCase() : '';
  const country = countryCodes.includes(code) ? code : '';
  const city = country && typeof rawCity === 'string' ? rawCity.trim().slice(0, 100) : '';
  return {country, city};
}

export function readLocation() {
  const query = new URLSearchParams(location.search);
  if (query.has('country')) return normalizeLocation(query.get('country'), query.get('city'));
  try {
    const saved = JSON.parse(localStorage.getItem(preference));
    return normalizeLocation(saved?.country, saved?.city);
  } catch {
    return normalizeLocation(null, null);
  }
}

export function saveLocation(place) {
  try {
    if (place.country) localStorage.setItem(preference, JSON.stringify(place));
    else localStorage.removeItem(preference);
  } catch { /* The current tab can still apply its location filter. */ }
}

export function LocationMenu({place,onChange,close}) {
  const {locale,t}=useLocale();
  const label = locationLabel(place.country, place.city, locale);
  const [country,setCountry]=useState(place.country);
  const [city,setCity]=useState(place.city);
  useEffect(()=>{setCountry(place.country);setCity(place.city);},[place.country,place.city]);
  return <details className="header-menu location-menu" name="header-menu">
    <summary aria-label={t('Browse settings')+(label?' ('+label+')':'')}>
      <span className="header-wide-label">{t('Browse settings')}</span>
      <span className="header-short-label browse-settings-symbol" aria-hidden="true">⋯</span>
    </summary>
    <div className="header-menu-content location-menu-content">
      <h2>{t('Seller location')}</h2>
      <form aria-label={t('Seller location')} onSubmit={event=>{event.preventDefault();onChange({country,city:city.trim()});close(true);}}>
        <LocationFields {...{country,city}} onCountry={value=>{setCountry(value);setCity('');}} onCity={setCity}/>
        <div className="location-menu-actions"><button type="submit" className="primary">{t('Apply location')}</button>
          {place.country&&<button type="button" onClick={()=>{onChange({country:'',city:''});close(true);}}>{t('Clear location')}</button>}
        </div>
      </form>
      <h2>{t('Language')}</h2>
      <div className="language-options"><LanguageOptions onChange={()=>close(true)}/></div>
    </div>
  </details>;
}
