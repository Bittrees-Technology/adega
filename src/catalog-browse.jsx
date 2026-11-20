import React, {useState} from 'react';
import {Paged, path, price, useResource} from './client.jsx';
import {useLocale} from './locale.jsx';
import {categoryLabel, categoryTemplates} from '../shared/category-templates.mjs';
import {countryCodes, countryName, openRegionSlug, wineOriginLabel} from '../shared/market-directory.mjs';
import {catalogFilters, homeLanguagePath, isFilteredCatalog, listingPath, marketPath, publicRoute, wineCountryPath} from '../shared/public-routes.mjs';
import {bottleConditions, sweetnessLevels, wineSummary} from '../shared/wine.mjs';
import {grapeVarieties,wineBlends} from '../shared/wine-varieties.mjs';
import {BlendOptions,GrapeOptions} from './wine.jsx';
import {browseMetadata, countryMetadata, originsMetadata} from '../shared/discovery-head.mjs';
import {useDiscoveryHead} from './discovery-head.jsx';
import {CartButton} from './buyer-cart.jsx';
import {ListingPhoto, ListingTags} from './listing-workspace.jsx';
import {LocationLabel} from './location-fields.jsx';

const refinements = ['q','template','vintage','grape','variety','blend','sweetness'];
const filterNames = catalogFilters;
const emptyFilters = Object.fromEntries(filterNames.map(key=>[key,'']));

function initialFilters() {
  const params = new URLSearchParams(location.search);
  return Object.fromEntries(filterNames.map(key=>[key,params.get(key) || '']));
}

export function WineOrigins() {
  const {locale,t}=useLocale();
  const directory=useResource('wine-regions');
  const countries=(directory.result?.countries || []).toSorted((a,b)=>countryName(a,locale).localeCompare(countryName(b,locale),locale));
  useDiscoveryHead(originsMetadata());
  return <section className="panel origin-directory">
    <h1>{t('Wine origins')}</h1>
    <p>{t('Choose a wine-producing country to explore its regions.')}</p>
    {directory.error ? <p role="alert">{t(directory.error)}</p> : directory.result ?
      <ul>{countries.map(code=><li key={code}><a href={wineCountryPath(code)}>{countryName(code,locale)}</a></li>)}</ul> :
      <p role="status">{t('Loading…')}</p>}
  </section>;
}

function WineCards({items,cart,place,open}) {
  const {locale,t}=useLocale();
  return <ul className="listing-list global-wine-list">{items.map(item=><li key={item.id}><article>
    {item.cover&&<ListingPhoto photo={item.cover}/>}
    <p className="wine-origin-kicker">{wineOriginLabel(item,locale)}</p>
    <h3><a href={path(listingPath(item.id),place)} onClick={event=>{
      if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      event.preventDefault();open(item.id);
    }}>{item.title}</a></h3>
    <p className="wine-summary">{wineSummary(item.wine,t)}</p>
    <p className="description">{item.description}</p><ListingTags tags={item.tags}/>
    <p className="listing-meta"><strong>{price(item,locale)}</strong>
      <span>{categoryLabel(item.category,item.category_template,locale)} · {t(bottleConditions[item.condition] || item.condition)}</span></p>
    {(item.country||item.city) && <p className="wine-seller-location">{t('Seller location')} <LocationLabel country={item.country} city={item.city}/></p>}
    <CartButton item={item} cart={cart}/>
  </article></li>)}</ul>;
}

export function Browse({open,revision,cart,place,changeLocation,clearLocation}) {
  const {locale,t}=useLocale();
  const {market:marketSlug,wineCountry} = publicRoute(location);
  const marketRequest = useResource(marketSlug?path('market',{slug:marketSlug}):null);
  const market = marketRequest.result;
  const directory = useResource('wine-regions');
  const countries = (directory.result?.countries || []).toSorted((a,b)=>countryName(a,locale).localeCompare(countryName(b,locale),locale));
  const regions = directory.result?.regions || [];
  const isHome = !marketSlug && !wineCountry;
  const [filters,setFilters] = useState(initialFilters);
  const [form,setForm] = useState(filters);
  const chosenRegion = regions.find(region=>region.slug===filters.region);
  const country = wineCountry || market?.origin_country || filters.origin_country || chosenRegion?.origin_country || '';
  const regionOptions = regions.filter(region=>country && region.origin_country===country);
  const query = {...filters,...place,market:market?.id,region:marketSlug?'':filters.region,
    origin_country:marketSlug?'':wineCountry||filters.origin_country};
  const active = filterNames.filter(key=>query[key]);
  const hasFilters = Boolean(market?.approved || active.length || place.country);
  const hasRemovableFilters = Boolean(
    active.some(key=>key!=='origin_country'||!wineCountry) || place.country
  );
  const labels = {
    template:categoryLabel(filters.template,filters.template,locale),
    vintage:filters.vintage.toLowerCase()==='nv'?t('Non-vintage'):filters.vintage,
    variety:grapeVarieties[filters.variety]?.[0],
    blend:t(filters.blend==='any'?'Blends only':wineBlends[filters.blend] || filters.blend),
    sweetness:t(sweetnessLevels[filters.sweetness] || filters.sweetness)
  };
  const marketLoading = marketSlug && !market && !marketRequest.error;
  const invalidCountry = wineCountry && (!countryCodes.includes(wineCountry) ||
    (directory.result && !countries.includes(wineCountry)));
  const metadata=invalidCountry ? {title:t('Page unavailable') + ' | Adega'} :
    wineCountry ? countryMetadata(wineCountry) : marketSlug && !market?.approved ? {title:'Adega'} : browseMetadata(market,locale,t);
  useDiscoveryHead({...metadata,indexable:!isFilteredCatalog(location.search)},
    marketLoading ? marketPath(marketSlug) : undefined);

  function update(patch) {
    const next = {...filters,...patch};
    setFilters(next);
    setForm(previous=>({...previous,...patch}));
    const url = new URL(location.href);
    for (const [key,value] of Object.entries({...place,...next})) {
      if (value) url.searchParams.set(key,value);
      else url.searchParams.delete(key);
    }
    history.replaceState(history.state,'',url);
  }

  function submit(event) {
    event.preventDefault();
    update(Object.fromEntries(refinements.map(key=>[key,form[key].trim()])));
  }

  function clearFilters() {
    update(emptyFilters);
    if (place.country) clearLocation();

  }

  function textField(name,label,maxLength,placeholder) {
    return <label>{t(label)}<input name={name} type="search" maxLength={maxLength} placeholder={placeholder}
      value={form[name]} onChange={event=>setForm({...form,[name]:event.target.value})}/></label>;
  }

  return <>
    {isHome && <section className="world-intro" aria-labelledby="adega-title">
      <div className="world-intro-copy">
        <h1 id="adega-title">{t('A world of wine')}</h1>
        <p>{t('Discover bottles by country, region, grape and vintage. Connect directly with sellers.')}</p>
      </div>
      <div className="world-intro-photo" aria-hidden="true"/>
    </section>}
    {directory.error&&<p className="error" role="alert">{t(directory.error)}</p>}
    {!isHome && <header className="region-page-heading">
      <nav aria-label={t('Wine origins')}><a href={path('/',{...place,...(locale==='en'?{}:{lang:locale})})+'#listings'}>{t('All origins')}</a>
        {market?.origin_country&&<a href={path(wineCountryPath(market.origin_country),place)}>{countryName(market.origin_country,locale)}</a>}
      </nav>
      <h1>{invalidCountry ? t('Page unavailable') : wineCountry ? t('Wines from {country}').replace('{country}',countryName(wineCountry,locale)) : market?.name || t('Wine region')}</h1>
    </header>}
    <section className="wine-catalog world-catalog" id="listings" aria-label={t('Wine listings')}>
      {isHome&&<h2>{t('Explore wines')}</h2>}
      {marketRequest.error&&<p role="alert">{t(marketRequest.error)}</p>}
      {marketLoading&&<p role="status">{t('Loading…')}</p>}
      {(!marketSlug||market?.approved)&&!invalidCountry&&<>
        <div className="world-filters">
          {!marketSlug&&<div className="world-filter-row">
            {isHome&&<label>{t('Wine origin country')}<select value={country} disabled={!directory.result}
              onChange={event=>update(event.target.value ? {origin_country:event.target.value,region:''} : emptyFilters)}>
              <option value="">{t('Choose a country')}</option>
              {countries.map(code=><option key={code} value={code}>{countryName(code,locale)}</option>)}
            </select></label>}
            <label>{t('Wine region')}<select value={filters.region} disabled={!country||!directory.result}
              onChange={event=>update({region:event.target.value})}>
              <option value="">{t(country?'All wine regions':'Choose a country first')}</option>
              {regionOptions.map(region=><option key={region.slug} value={region.slug}>{region.name}</option>)}
              {country&&<option value={openRegionSlug}>{t('Other regions')}</option>}
            </select></label>
          </div>}
          {hasFilters&&<details className="advanced-wine-filters">
            <summary>{t('More filters')}</summary>
            <form className="world-refinement-form" onSubmit={submit} role="search" aria-label={t('Filter wines')}>
              {textField('q','Wine, producer or grape',120,t('e.g. Barolo'))}
              <label>{t('Wine type')}<select value={form.template} onChange={event=>setForm({...form,template:event.target.value})}>
                <option value="">{t('All wine types')}</option>
                {Object.keys(categoryTemplates).map(type=><option key={type} value={type}>{categoryLabel(type,type,locale)}</option>)}
              </select></label>
              {textField('vintage','Vintage year or NV',4,'2020')}
              <label>{t('Grape variety')}<select name="variety" value={form.variety || (form.grape?'legacy':'')}
                onChange={event=>setForm({...form,variety:event.target.value,grape:''})}>
                <option value="">{t('All grape varieties')}</option>
                {form.grape&&!form.variety&&<option value="legacy">{form.grape}</option>}
                <GrapeOptions/>
              </select></label>
              <label>{t('Blend')}<select name="blend" value={form.blend} onChange={event=>setForm({...form,blend:event.target.value})}>
                <option value="">{t('All wines')}</option>
                <option value="any">{t('Blends only')}</option>
                <BlendOptions/>
              </select></label>
              <label>{t('Sweetness')}<select value={form.sweetness} onChange={event=>setForm({...form,sweetness:event.target.value})}>
                <option value="">{t('Any sweetness')}</option>
                {Object.entries(sweetnessLevels).map(([key,label])=><option key={key} value={key}>{t(label)}</option>)}
              </select></label>
              <button type="submit" className="primary">{t('Apply filters')}</button>
            </form>
          </details>}
        </div>
        {hasRemovableFilters&&<div className="selected-wine-filters">
          {active.filter(key=>refinements.includes(key)).map(key=>
            <button type="button" key={key} aria-label={t('Remove filter {value}').replace('{value}',labels[key]??filters[key])}
              onClick={()=>update({[key]:''})}>
              <span>{labels[key]??filters[key]}</span> <span aria-hidden="true">×</span>
            </button>)}
          {place.country&&<button type="button" onClick={changeLocation}>{t('Seller location')}{' '}
            <LocationLabel {...place}/></button>}
          <button type="button" onClick={clearFilters}>{t('Clear filters')}</button>
        </div>}
        {hasFilters ?
          <Paged key={path('listings',query)} route="listings" revision={revision} query={query} renderEmpty render={items=>items.length ?
            <WineCards {...{items,cart,place,open}}/> : <p className="wine-catalog-empty">{t('No wines match these filters.')}</p>}/> :
          <p className="wine-catalog-empty" role="status">{t('Choose a country to see wines.')}</p>}
      </>}
    </section>
  </>;
}
