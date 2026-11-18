import React from 'react';
import {useResource} from './client.jsx';
import {useLocale} from './locale.jsx';
import {categoryTemplates} from '../shared/category-templates.mjs';
import {marketGroups} from '../shared/market-directory.mjs';
import {marketPath} from '../shared/public-routes.mjs';

export function MarketDirectory({filters,revision,selectedTemplate,categoryHref,selectTemplate,selectMarket}) {
  const {locale,t}=useLocale();
  const {result,error}=useResource('markets',revision);
  const query=new URLSearchParams(Object.entries(filters).filter(([,value])=>value));
  const suffix=query.size?'?'+query:'';
  return <>{error&&<p role="alert">{t(error)}</p>}<div className="market-groups">
    {Object.entries(marketGroups).map(([key,group])=>{
      const market=result?.items.find(item=>item.approved&&item.market_group===key);
      return <section key={key} className="market-group">
        <h2>{market?<a href={marketPath(market.slug)+suffix} onClick={event=>{
          if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
          event.preventDefault();selectMarket(market);
        }}>{t(group.label)}</a>:t(group.label)}</h2>
        <ul className="category-directory">{group.categories.map(template=><li key={template}>
          <a href={categoryHref(template)} aria-current={selectedTemplate===template?'true':undefined} onClick={event=>{
            if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
            event.preventDefault();selectTemplate(template);
          }}>{categoryTemplates[template][locale]}</a>
        </li>)}</ul>
      </section>;
    })}
  </div></>;
}
