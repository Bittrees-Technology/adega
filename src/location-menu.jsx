import React,{useEffect,useState} from 'react';
import {useLocale} from './locale.jsx';
import {LocationFields,LocationLabel} from './location-fields.jsx';
import {countryCodes} from '../shared/market-directory.mjs';

export function readLocation() {
  const query=new URLSearchParams(location.search);
  const raw=(query.get('country')||'').toUpperCase();
  const country=countryCodes.includes(raw)?raw:'';
  return {country,city:country?(query.get('city')||'').trim().slice(0,100):''};
}

export function LocationMenu({place,onChange,close}) {
  const {t}=useLocale();
  const [country,setCountry]=useState(place.country);
  const [city,setCity]=useState(place.city);
  useEffect(()=>{setCountry(place.country);setCity(place.city);},[place.country,place.city]);
  return <details className="header-menu location-menu" name="header-menu">
    <summary>{t('Location')}{place.country&&<span className="location-active" aria-label={t('Location filter active')}/>}</summary>
    <div className="header-menu-content location-menu-content">
      {place.country&&<p className="location-current"><LocationLabel {...place}/></p>}
      <form onSubmit={event=>{event.preventDefault();onChange({country,city:city.trim()});close(true);}}>
        <LocationFields {...{country,city}} onCountry={value=>{setCountry(value);setCity('');}} onCity={setCity}/>
        <div className="location-menu-actions"><button type="submit" className="primary">{t('Apply location')}</button>
          {place.country&&<button type="button" onClick={()=>{onChange({country:'',city:''});close(true);}}>{t('Clear location')}</button>}
        </div>
      </form>
    </div>
  </details>;
}
