import React from 'react';
import {useLocale} from './locale.jsx';
import {bottleConditions,sweetnessLevels,wineFields} from '../shared/wine.mjs';

export function WineFields({value, onChange, locked}) {
  const {t} = useLocale();
  const set = (key,text) => onChange({...value,[key]:text});
  const nonVintage = value.vintage === 'nv';
  return <fieldset className="listing-fields" disabled={locked}>
    <legend>{t('Wine details')}</legend>
    <div className="wine-fields">
      <label>{t('Producer')}<input maxLength={wineFields.producer.max} value={value.producer || ''}
        onChange={event=>set('producer',event.target.value)}/></label>
      <div className="wine-vintage">
        <label>{t('Vintage')}<input inputMode="numeric" autoComplete="off" placeholder="2021"
          maxLength={4} disabled={nonVintage} value={nonVintage ? '' : value.vintage || ''}
          onChange={event=>set('vintage',event.target.value)}/></label>
        <label className="shipping-choice"><input type="checkbox" checked={nonVintage}
          onChange={event=>set('vintage',event.target.checked ? 'nv' : '')}/>{t('Non-vintage')}</label>
      </div>
      {['grapes','appellation','volume','abv','quantity'].map(key => <label key={key}>{t(wineFields[key].label)}
        <input inputMode={key==='abv'?'decimal':['volume','quantity'].includes(key)?'numeric':undefined}
          maxLength={wineFields[key].max} value={value[key] || ''} onChange={event=>set(key,event.target.value)}/>
      </label>)}
      <label>{t('Sweetness')}<select value={value.sweetness || ''} onChange={event=>set('sweetness',event.target.value)}>
        <option value="">{t('Select if known')}</option>
        {Object.entries(sweetnessLevels).map(([key,label])=><option value={key} key={key}>{t(label)}</option>)}
      </select></label>
    </div>
  </fieldset>;
}

export function WineDetails({wine, condition}) {
  const {locale,t} = useLocale();
  const decimal = new Intl.NumberFormat(locale,{maximumFractionDigits:2,useGrouping:false});
  const details = Object.entries(wineFields).flatMap(([key,{label}]) => {
    if (key==='origin'||key==='origin_country'||!wine?.[key]) return [];
    const value = key === 'vintage' && wine[key] === 'nv' ? t('Non-vintage') :
      key === 'sweetness' ? t(sweetnessLevels[wine[key]]) :
      key === 'abv' && Number.isFinite(Number(wine[key])) ? decimal.format(wine[key]) : wine[key];
    return [[key,t(label),value]];
  });
  if (bottleConditions[condition]) details.push(['condition',t('Bottle condition'),t(bottleConditions[condition])]);
  return details.length > 0 && <dl className="wine-specs">{details.map(([key,label,value])=>
    <div key={key}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
