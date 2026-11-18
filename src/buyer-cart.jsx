import React,{useEffect,useState} from 'react';
import {cartStorageKey,maxCartItems} from '../shared/buyer-cart.mjs';
import {uuid} from '../shared/identifiers.mjs';
import {listingPath} from '../shared/public-routes.mjs';
import {currencySymbol,formatPriceUnits,priceUnits} from '../shared/currencies.mjs';
import {path,price,useResource} from './client.jsx';
import {ListingPhoto} from './listing-workspace.jsx';
import {useLocale} from './locale.jsx';

function readCart(value) {
  try {
    const entries = JSON.parse(value);
    if (!Array.isArray(entries)) return [];
    const unique = new Map();
    for (const entry of entries) {
      if (typeof entry?.id !== 'string' || !uuid(entry.id) || typeof entry.title !== 'string') continue;
      const id = entry.id.toLowerCase();
      if (!unique.has(id)) unique.set(id,{id,title:entry.title.slice(0,120)});
      if (unique.size === maxCartItems) break;
    }
    return [...unique.values()];
  } catch {
    return [];
  }
}

export function useBuyerCart() {
  const [entries,setEntries] = useState(() => {
    try { return readCart(localStorage.getItem(cartStorageKey)); }
    catch { return []; }
  });
  const [notice,setNotice] = useState(null);
  useEffect(() => {
    function sync(event) {
      if (event.storageArea===localStorage && (event.key===cartStorageKey || event.key===null)) {
        setEntries(readCart(event.newValue));
      }
    }
    window.addEventListener('storage',sync);
    return () => window.removeEventListener('storage',sync);
  },[]);

  function save(next,message) {
    setEntries(next);
    try {
      localStorage.setItem(cartStorageKey,JSON.stringify(next));
      setNotice({text:message});
    } catch {
      setNotice({text:'Saved items updated for this visit.',visible:true});
    }
  }

  function remove(id) {
    save(entries.filter(entry=>entry.id!==id),'Item removed from saved items.');
  }

  function add(item) {
    if (entries.some(entry=>entry.id===item.id)) return;
    if (entries.length>=maxCartItems) {
      setNotice({text:'You can save up to 40 items.',visible:true});
      return;
    }
    save([...entries,{id:item.id,title:item.title}],'Item saved.');
  }

  return {entries,add,remove,notice};
}

export function CartButton({item,cart}) {
  const {t} = useLocale();
  const added = cart.entries.some(entry=>entry.id===item.id);
  return <button type="button"
    onClick={()=>added?cart.remove(item.id):cart.add(item)}>
    {t(added?'Remove from saved items':'Save item')}
  </button>;
}

export function BuyerCart({cart,open,browse,revision}) {
  const {t,locale} = useLocale();
  const [attempt,setAttempt] = useState(0);
  const ids = cart.entries.map(entry=>entry.id).join(',');
  const {result,error} = useResource(ids?path('cart-items',{ids}):null,revision+attempt);
  const available = new Map(result?.items.map(item=>[item.id,item]));
  const groups = new Map();
  const unavailable = [];
  const totals = new Map();
  for (const entry of cart.entries) {
    const item = available.get(entry.id);
    if (!item) {
      unavailable.push(entry);
      continue;
    }
    const items = groups.get(item.seller_group) || [];
    groups.set(item.seller_group,[...items,item]);
    const units = priceUnits(item.price,item.currency);
    if (units!==null) totals.set(item.currency,(totals.get(item.currency)||0n)+units);
  }

  return <section className="panel buyer-cart">
    <header className="cart-heading">
      <h1>{t('Saved items')}</h1>
      <button type="button" onClick={browse}>{t('Continue browsing')}</button>
    </header>
    {!ids&&<p>{t('You have no saved items yet.')}</p>}
    {ids&&!result&&!error&&<p role="status">{t('Checking current listings…')}</p>}
    {ids&&error&&<>
      <p role="alert">{t('Could not check availability. Your items are still saved.')}</p>
      <button type="button" onClick={()=>setAttempt(value=>value+1)}>{t('Retry')}</button>
    </>}
    {ids&&result&&!error&&<>
      {groups.size>0&&<p className="muted">{t('Use Kioski Chat to arrange payment and delivery with each seller.')}</p>}
      {[...groups].map(([group,items])=><section key={group} className="cart-group">
        <h2>{items[0].seller_name}</h2>
        <ul className="cart-items">
          {items.map(item=><li key={item.id} className="cart-item">
            <div className="cart-item-summary">
              {item.cover&&<ListingPhoto photo={item.cover}/>}
              <div className="cart-item-details">
                <a href={listingPath(item.id)} onClick={event=>{
                  if (event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
                  event.preventDefault();
                  open(item.id);
                }}>{item.title}</a>
                <span className="muted">{t(item.market)}</span>
              </div>
            </div>
            <strong>{price(item,locale)}</strong>
            <div className="cart-item-actions">
              <a className="cart-message" href={listingPath(item.id)+'#chat'} onClick={event=>{
                if (event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
                event.preventDefault();
                open(item.id,true);
              }}>{t('Message seller')}</a>
              <button type="button" aria-label={t('Remove from saved items')+' ('+item.title+')'}
                onClick={()=>cart.remove(item.id)}>{t('Remove')}</button>
            </div>
          </li>)}
        </ul>
      </section>)}
      {unavailable.length>0&&<section className="cart-group">
        <h2>{t('Unavailable items')}</h2>
        <ul className="cart-items">
          {unavailable.map(entry=><li key={entry.id} className="cart-item">
            <span className="cart-item-details">{entry.title}</span>
            <button type="button" aria-label={t('Remove from saved items')+' ('+entry.title+')'}
              onClick={()=>cart.remove(entry.id)}>{t('Remove')}</button>
          </li>)}
        </ul>
      </section>}
      {totals.size>0&&<div className="cart-totals">
        <h2>{t('Listed prices')}</h2>
        <ul className="cart-items">{[...totals].map(([currency,units])=><li key={currency}>
          <span>{currencySymbol(currency)}</span> <strong>{formatPriceUnits(units,currency,locale)}</strong>
        </li>)}</ul>
      </div>}
    </>}
  </section>;
}
