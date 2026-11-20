import React from 'react';
import {countryCodes,locationLabel} from '../shared/market-directory.mjs';
import {useLocale} from './locale.jsx';

export function CountrySelect({value,onChange,name='country',empty='Any country',label='Country'}) {
  const {locale,t}=useLocale();
  const names=new Intl.DisplayNames(locale,{type:'region'});
  const options=countryCodes.map(code=>({code,name:names.of(code)}))
    .sort((a,b)=>a.name.localeCompare(b.name,locale));
  return <select aria-label={t(label)} autoComplete={name==='country'?'country':'off'} name={name} value={value} onChange={onChange}>
    <option value="">{t(empty)}</option>
    {options.map(({code,name})=><option key={code} value={code}>{name}</option>)}
  </select>;
}

export function LocationFields({country,city,onCountry,onCity,empty='Any country'}) {
  const {t}=useLocale();
  return <div className="location-fields">
    <label>{t('Country')}<CountrySelect value={country} empty={empty} onChange={event=>onCountry(event.target.value)}/></label>
    <label>{t('City')}<input name="city" value={city} onChange={event=>onCity(event.target.value)}
      placeholder={t(country?'Any city':'Choose a country first')} disabled={!country} maxLength={100} autoComplete="address-level2"/></label>
  </div>;
}

export function LocationLabel({country,city}) {
  const {locale}=useLocale();
  return country||city ? <span className="muted location-label">{locationLabel(country,city,locale)}</span> : null;
}
