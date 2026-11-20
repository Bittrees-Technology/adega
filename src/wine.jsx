import React from 'react';
import {useLocale} from './locale.jsx';
import {bottleConditions,sweetnessLevels,wineFields} from '../shared/wine.mjs';
import {grapeGroups,grapeVarieties,maxWineVarieties,wineBlends,wineGrapeNames} from '../shared/wine-varieties.mjs';

export function GrapeOptions({exclude = []}) {
  const {t} = useLocale();
  return Object.entries(grapeGroups).map(([group,grapes])=><optgroup key={group} label={t(group)}>
    {Object.entries(grapes).filter(([id])=>!exclude.includes(id)).map(([id,names])=>
      <option key={id} value={id}>{names.join(' / ')}</option>)}
  </optgroup>);
}

export function BlendOptions() {
  const {t} = useLocale();
  return Object.entries(wineBlends).map(([id,label])=><option key={id} value={id}>{t(label)}</option>);
}

export function WineFields({value, onChange, locked}) {
  const {t} = useLocale();
  const set = (key,next) => onChange({...value,[key]:next});
  const nonVintage = value.vintage === 'nv';
  const varieties = value.varieties || [];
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
      <div className="wine-composition">
        <div className="wine-fields">
          <label>{t('Grape varieties')}<select value="" name="add-variety" disabled={varieties.length>=maxWineVarieties}
            onChange={event=>set('varieties',[...varieties,event.target.value])}>
            <option value="" disabled>{t('Add a grape')}</option>
            <GrapeOptions exclude={varieties}/>
          </select></label>
          <label>{t('Blend')}<select value={value.blend || ''} name="blend" onChange={event=>set('blend',event.target.value)}>
            <option value="">{t('Select if known')}</option>
            <BlendOptions/>
          </select></label>
        </div>
        {varieties.length>0&&<ul className="selected-wine-filters" aria-label={t('Grape varieties')}>
          {varieties.map(id=><li key={id}><button type="button"
            aria-label={t('Remove grape {value}').replace('{value}',grapeVarieties[id][0])}
            onClick={()=>set('varieties',varieties.filter(grape=>grape!==id))}>
            <span>{grapeVarieties[id][0]}</span> <span aria-hidden="true">×</span>
          </button></li>)}
        </ul>}
        <label>{t('Other grapes or notes')}<input maxLength={wineFields.grapes.max} value={value.grapes || ''}
          onChange={event=>set('grapes',event.target.value)}/></label>
      </div>
      {['appellation','volume','abv','quantity'].map(key => <label key={key}>{t(wineFields[key].label)}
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
    const raw = key === 'grapes' ? wineGrapeNames(wine) : wine?.[key];
    if (key==='origin'||key==='origin_country'||!raw) return [];
    const value = key === 'vintage' && raw === 'nv' ? t('Non-vintage') :
      key === 'sweetness' ? t(sweetnessLevels[raw]) :
      key === 'blend' ? t(wineBlends[raw] || raw) :
      key === 'abv' && Number.isFinite(Number(raw)) ? decimal.format(raw) : raw;
    return [[key,t(label),value]];
  });
  if (bottleConditions[condition]) details.push(['condition',t('Bottle condition'),t(bottleConditions[condition])]);
  return details.length > 0 && <dl className="wine-specs">{details.map(([key,label,value])=>
    <div key={key}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
