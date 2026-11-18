import React from 'react';
import {Paged} from './client.jsx';
import {useLocale} from './locale.jsx';
import {categoryTemplates} from '../shared/category-templates.mjs';
import {marketGroups} from '../shared/market-directory.mjs';
import {marketPath} from '../shared/public-routes.mjs';
import {LocationLabel} from './location-fields.jsx';

export function MarketDirectory({filters,revision,selectedTemplate,categoryHref,selectTemplate,selectMarket}) {
  const {locale,t}=useLocale();
  const locationQuery=new URLSearchParams(Object.entries(filters).filter(([key,value])=>['country','city','group'].includes(key)&&value));
  const suffix=locationQuery.size?'?'+locationQuery:'';

  return <Paged route="markets" query={filters} cursor="after" revision={revision} renderEmpty
    render={items=><div className="market-groups">
      {Object.entries(marketGroups).filter(([key])=>!filters.group||filters.group===key).map(([key,group])=>{
        const markets=items.filter(item=>(item.market_group||'other')===key);
        return <section key={key} className="market-group">
          <h2>{t(group.label)}</h2>
          {group.categories.length>0&&<ul className="category-directory">{group.categories.map(template=>
            <li key={template}><a href={categoryHref(template)} aria-current={selectedTemplate===template?'true':undefined} onClick={event=>{
              if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
              event.preventDefault();selectTemplate(template);
            }}>{categoryTemplates[template][locale]}</a></li>)}</ul>}
          {markets.length>0&&<ul className="group-market-links">{markets.map(market=><li key={market.id}>
            <a href={marketPath(market.slug)+suffix} onClick={event=>{
              if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
              event.preventDefault();selectMarket(market);
            }}>{market.name}</a>
            <LocationLabel country={market.country} city={market.city}/>
          </li>)}</ul>}
          {key==='other'&&!markets.length&&<p className="muted">{t('No matching markets in this group.')}</p>}
        </section>;
      })}
    </div>}/>;
}
