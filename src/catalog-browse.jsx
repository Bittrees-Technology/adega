import React, {useState} from 'react';
import {Paged, path, price, useResource} from './client.jsx';
import {useLocale} from './locale.jsx';
import {categoryLabel, categoryTemplates} from '../shared/category-templates.mjs';
import {countryCodes, countryName, featuredWineRegions, openRegionSlug, wineOriginLabel} from '../shared/market-directory.mjs';
import {listingPath, marketPath, publicRoute, wineCountryPath} from '../shared/public-routes.mjs';
import {bottleConditions, sweetnessLevels, wineSummary} from '../shared/wine.mjs';
import {fiatCurrencies, cryptoCurrencies, currencySymbol} from '../shared/currencies.mjs';
import {browseMetadata, countryMetadata} from '../shared/discovery-head.mjs';
import {useDiscoveryHead} from './discovery-head.jsx';
import {CartButton} from './buyer-cart.jsx';
import {ListingPhoto, ListingTags} from './listing-workspace.jsx';
import {LocationLabel} from './location-fields.jsx';

const filterNames = ['template','origin_country','region','q','vintage','grape','sweetness','currency'];
const emptyFilters = Object.fromEntries(filterNames.map(key=>[key,'']));
const advancedFilters = ['vintage','grape','sweetness','currency'];
const currencies = [...fiatCurrencies.toSorted(), ...Object.keys(cryptoCurrencies)];

function initialFilters() {
  const params = new URLSearchParams(location.search);
  return Object.fromEntries(filterNames.map(key=>[key,params.get(key) || '']));
}

function CountryDirectory({directory,place,country}) {
  const {locale,t} = useLocale();
  if (!directory) return null;
  const regions = directory.regions.filter(region=>region.origin_country===country);
  if (country) return regions.length > 0 && <nav className="regional-links" aria-label={t('Wine regions')}>
    <ul>{regions.map(region=><li key={region.slug}><a href={path(marketPath(region.slug),place)}>{region.name}</a></li>)}</ul>
  </nav>;
  const featured = Object.keys(featuredWineRegions).filter(code=>directory.countries.includes(code));
  const remaining = directory.countries.filter(code=>!featured.includes(code))
    .toSorted((a,b)=>countryName(a,locale).localeCompare(countryName(b,locale),locale));
  return <section className="country-directory" id="origins" aria-labelledby="origin-heading">
    <div className="origin-heading">
      <h2 id="origin-heading">{t('Browse by origin')}</h2>
      <p>{t('Find the country where the wine was made.')}</p>
    </div>
    <ul className="featured-origins">{featured.map(code=>{
      const example=directory.regions.find(region=>region.slug===featuredWineRegions[code]);
      return <li key={code}><a href={path(wineCountryPath(code),place)}>
        <strong>{countryName(code,locale)}</strong>
        <span>{example?.name}</span>
      </a></li>;
    })}</ul>
    {remaining.length>0 && <details className="more-origins">
      <summary>{t('More wine countries')}</summary>
      <nav className="regional-links" aria-label={t('More wine countries')}>
        <ul>{remaining.map(code=><li key={code}><a href={path(wineCountryPath(code),place)}>{countryName(code,locale)}</a></li>)}</ul>
      </nav>
    </details>}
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

export function Browse({open,revision,cart,place,changeLocation}) {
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
  const country = wineCountry || market?.origin_country || filters.origin_country;
  const regionOptions = regions.filter(region=>region.origin_country && (!country || region.origin_country===country));
  const groups = country ? [country] : countries;
  const query = {...filters,...place,market:market?.id,region:marketSlug?'':filters.region,
    origin_country:marketSlug?'':wineCountry||filters.origin_country};
  const active = filterNames.filter(key=>filters[key] && (key!=='origin_country' || isHome) && (key!=='region' || !marketSlug));
  const labels = {
    template:categoryLabel(filters.template,filters.template,locale),
    origin_country:countryCodes.includes(filters.origin_country)?countryName(filters.origin_country,locale):filters.origin_country,
    region:regions.find(region=>region.slug===filters.region)?.name || filters.region,
    vintage:filters.vintage.toLowerCase()==='nv'?t('Non-vintage'):filters.vintage,
    sweetness:t(sweetnessLevels[filters.sweetness] || filters.sweetness),
    currency:currencySymbol(filters.currency)
  };
  const marketLoading = marketSlug && !market && !marketRequest.error;
  const invalidCountry = wineCountry && (!countryCodes.includes(wineCountry) ||
    (directory.result && !countries.includes(wineCountry)));
  useDiscoveryHead(invalidCountry ? {title:'Page unavailable | Adega'} :
    wineCountry ? countryMetadata(wineCountry) : marketSlug && !market?.approved ? {title:'Adega'} : browseMetadata(market),
    marketLoading ? marketPath(marketSlug) : undefined);

  function update(patch) {
    const next = {...filters,...patch};
    setFilters(next);
    setForm(previous=>({...previous,...patch}));
    history.replaceState(history.state,'',path(location.pathname,{...place,...next})+location.hash);
  }

  function submit(event) {
    event.preventDefault();
    update(Object.fromEntries(filterNames.map(key=>[key,form[key].trim()])));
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
        <div className="world-intro-actions">
          <a className="primary world-action" href="#listings">{t('Browse wines')}</a>
          <a className="world-action" href="#origins">{t('Explore origins')}</a>
        </div>
      </div>
      <div className="world-intro-photo" aria-hidden="true"/>
    </section>}
    {isHome && <CountryDirectory directory={directory.result} place={place}/>}
    {directory.error&&<p className="error" role="alert">{t(directory.error)}</p>}
    {!isHome && <header className="region-page-heading">
      <nav aria-label={t('Wine origins')}><a href={path('/',place)+'#origins'}>{t('All origins')}</a>
        {market?.origin_country&&<a href={path(wineCountryPath(market.origin_country),place)}>{countryName(market.origin_country,locale)}</a>}
      </nav>
      <h1>{invalidCountry ? t('Page unavailable') : wineCountry ? t('Wines from {country}').replace('{country}',countryName(wineCountry,locale)) : market?.name || t('Wine region')}</h1>
      {wineCountry&&<CountryDirectory directory={directory.result} place={place} country={wineCountry}/>}
    </header>}
    <section className="wine-catalog world-catalog" id="listings" aria-label={t('Wine listings')}>
      {isHome&&<h2>{t('Explore wines')}</h2>}
      {marketRequest.error&&<p role="alert">{t(marketRequest.error)}</p>}
      {marketLoading&&<p role="status">{t('Loading…')}</p>}
      {(!marketSlug||market?.approved)&&!invalidCountry&&<>
        <div className="wine-type-options" role="group" aria-label={t('Wine types')}>
          <button type="button" aria-pressed={!filters.template} onClick={()=>update({template:''})}>{t('All wines')}</button>
          {Object.keys(categoryTemplates).map(type=><button type="button" key={type} aria-pressed={filters.template===type}
            onClick={()=>update({template:type})}>{categoryLabel(type,type,locale)}</button>)}
        </div>
        <form className="world-filters" onSubmit={submit} role="search" aria-label={t('Find wine')}>
          <div className="world-filter-row" data-scope={marketSlug?'region':wineCountry?'country':'world'}>
            {textField('q','Wine or producer',120,t('e.g. Barolo or Touriga Nacional'))}
            {isHome&&<label>{t('Wine origin country')}<select value={filters.origin_country}
              onChange={event=>update({origin_country:event.target.value,region:''})}>
              <option value="">{t('All origins')}</option>
              {countries.map(code=><option key={code} value={code}>{countryName(code,locale)}</option>)}
            </select></label>}
            {!marketSlug&&<label>{t('Wine region')}<select value={filters.region}
              onChange={event=>update({region:event.target.value})}>
              <option value="">{t('All wine regions')}</option>
              {groups.map(code=>{
                const options=regionOptions.filter(region=>region.origin_country===code);
                return options.length>0&&<optgroup key={code} label={countryName(code,locale)}>
                  {options.map(region=><option key={region.slug} value={region.slug}>{region.name}</option>)}
                </optgroup>;
              })}
              <option value={openRegionSlug}>{t('Other regions')}</option>
            </select></label>}
            <button type="submit" className="primary">{t('Search wines')}</button>
          </div>
          <details className="advanced-wine-filters" open={advancedFilters.some(key=>filters[key]) || undefined}>
            <summary>{t('More filters')}</summary>
            <div className="world-filter-row">
              {textField('vintage','Vintage year or NV',4,'2020')}
              {textField('grape','Grape variety',80,'')}
              <label>{t('Sweetness')}<select value={form.sweetness} onChange={event=>setForm({...form,sweetness:event.target.value})}>
                <option value="">{t('Any sweetness')}</option>
                {Object.entries(sweetnessLevels).map(([key,label])=><option key={key} value={key}>{t(label)}</option>)}
              </select></label>
              <label>{t('Listing currency')}<select value={form.currency} onChange={event=>setForm({...form,currency:event.target.value})}>
                <option value="">{t('Any currency')}</option>
                {currencies.map(code=><option key={code} value={code}>{currencySymbol(code)}</option>)}
              </select></label>
              <button type="submit">{t('Apply filters')}</button>
            </div>
          </details>
        </form>
        {(active.length>0 || place.country)&&<div className="selected-wine-filters">
          {active.map(key=><button type="button" key={key} aria-label={t('Remove filter {value}').replace('{value}',labels[key]??filters[key])}
            onClick={()=>update({[key]:'',...(key==='origin_country'&&{region:''})})}>
            {labels[key]??filters[key]} <span aria-hidden="true">×</span>
          </button>)}
          {active.length>1&&<button type="button" onClick={()=>update(emptyFilters)}>
            {t('Clear filters')}</button>}
          {place.country&&<button type="button" onClick={changeLocation}>{t('Seller location')}{' '}
            <LocationLabel {...place}/></button>}
        </div>}
        <Paged route="listings" revision={revision} query={query} renderEmpty render={items=>items.length ?
          <WineCards {...{items,cart,place,open}}/> : <div className="wine-catalog-empty">
            <h3>{t(active.length||place.country?'No wines match these filters.':'No wines listed here yet.')}</h3>
            {active.length ? <button type="button" onClick={()=>update(emptyFilters)}>
              {t('Clear filters')}</button> : <a href={path('/',{...place,seller:'listings'})}>{t('Sell wine')}</a>}
          </div>}/>
      </>}
    </section>
  </>;
}
