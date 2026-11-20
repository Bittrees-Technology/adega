import React from 'react';
import {path, useResource} from './client.jsx';
import {CountrySelect} from './location-fields.jsx';
import {useLocale} from './locale.jsx';
import {categoryLabel} from '../shared/category-templates.mjs';
import {openRegionSlug} from '../shared/market-directory.mjs';
import {wineFields} from '../shared/wine.mjs';

export function ListingPlacement({market,category,selectMarket,selectCategory,locked,wine,changeWine}) {
  const {locale,t}=useLocale();
  const directory=useResource('wine-regions');
  const types=useResource(market?.approved ? path('categories',{market:market.id}) : null);
  const country=market?.origin_country || wine.origin_country || '';
  const customRegion=market?.slug===openRegionSlug;
  const regions=directory.result?.regions || [];
  const matching=regions.filter(region=>country && region.origin_country===country);
  const other=regions.find(region=>region.slug===openRegionSlug);
  const missingRegion=market && !matching.some(region=>region.id===market.id) && market.id!==other?.id;

  function selectCountry(code) {
    changeWine({...wine,origin_country:code,origin:customRegion&&code?wine.origin||'':''});
    if (!customRegion || !code) selectMarket(null);
  }

  function selectRegion(id) {
    const region=regions.find(entry=>entry.id===id) || null;
    changeWine({...wine,origin_country:country,origin:region?.slug===openRegionSlug?wine.origin||'':''});
    selectMarket(region);
  }

  return <fieldset className="listing-fields wine-placement" disabled={locked}>
    <legend>{t('Wine origin and type')}</legend>
    <div className="wine-fields">
      <label>{t('Wine origin country')}<CountrySelect label="Wine origin country" name="origin_country"
        empty="Choose the wine’s country" value={country} onChange={event=>selectCountry(event.target.value)}/></label>
      <label>{t('Wine region')}<select value={market?.id||''} disabled={!directory.result||(!country&&!customRegion)}
        onChange={event=>selectRegion(event.target.value)}>
        <option value="">{t('Choose a wine region')}</option>
        {matching.map(region=><option key={region.slug} value={region.id}>{region.name}</option>)}
        {other&&<option value={other.id}>{t('Other region')}</option>}
        {missingRegion&&<option value={market.id}>{market.name}</option>}
      </select></label>
      {customRegion&&<label>{t(country?'Region name':'Country and region of origin')}<input maxLength={wineFields.origin.max}
        value={wine.origin||''} onChange={event=>changeWine({...wine,origin:event.target.value})}/></label>}
      <label>{t('Wine type')}<select value={category?.id||''} disabled={!market?.approved||!types.result}
        onChange={event=>selectCategory(types.result?.items.find(type=>type.id===event.target.value)||null)}>
        <option value="">{t('Choose a wine type')}</option>
        {(types.result?.items || (category?[category]:[])).map(type=><option key={type.id} value={type.id}>
          {categoryLabel(type.name,type.template_key,locale)}</option>)}
      </select></label>
    </div>
    {(directory.error||types.error)&&<p role="alert">{t(directory.error||types.error)}</p>}
  </fieldset>;
}
