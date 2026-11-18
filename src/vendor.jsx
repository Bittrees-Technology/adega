import React, {useState} from 'react';
import {ActionForm, api, Paged, path, price, useResource} from './client.jsx';
import {useLocale} from './locale.jsx';
import {categoryLabel} from '../shared/category-templates.mjs';
import {listingPath} from '../shared/public-routes.mjs';
import {ListingPhoto} from './listing-workspace.jsx';
import {CartButton} from './buyer-cart.jsx';

export function Rating({type, id, summary, account, signIn}) {
  const {locale, t} = useLocale();
  const [revision, setRevision] = useState(0);
  const {result: fresh} = useResource(revision ? path(type, {id}) : null, revision, true);
  const {result: own, error} = useResource(account ? path('rating', {type, id}) : null, revision, true);
  const {average, count} = fresh?.rating ?? summary ?? {};
  const number = new Intl.NumberFormat(locale, {maximumFractionDigits:1});
  return <section className="subsection rating-panel">
    <h2>{t(type === 'listing' ? 'Listing ratings' : 'Vendor ratings')}</h2>
    <p role="status">{count ? <>
      <span aria-hidden="true">★ </span>{t('{score} out of 5').replace('{score}', number.format(average))}
      {' · '}{t('Ratings received')} {number.format(count)}
    </> : t('No ratings yet.')}</p>
    {!account && <button type="button" onClick={signIn}>{t('Sign in to rate')}</button>}
    {account && error && <p role="alert">{t(error)}</p>}
    {account && own?.canRate && <ActionForm key={type+id} className="form rating-form" button="Save rating"
      complete="Rating saved." onSubmit={async ({score}) => {
        await api('rating', {data:{type,id,score:Number(score)}});
        setRevision(value=>value+1);
      }}>
      <label>{t('Your rating')}<select name="score" defaultValue={own.score ?? ''} required>
        <option value="" disabled>{t('Choose a rating')}</option>
        {[5,4,3,2,1].map(score=><option key={score} value={score}>
          {t('{score} out of 5').replace('{score}', number.format(score))}
        </option>)}
      </select></label>
    </ActionForm>}
  </section>;
}

export function Vendor({id, account, signIn, cart, revision, openListing}) {
  const {locale, t} = useLocale();
  const {result: vendor, error} = useResource(path('vendor',{id}), revision);
  if (error) return <p role="alert">{t(error)}</p>;
  if (!vendor) return <p role="status">{t('Loading…')}</p>;
  return <article className="panel vendor-profile">
    <h1>{vendor.name}</h1>
    {vendor.bio && <p className="description">{vendor.bio}</p>}
    <Rating key={vendor.id} type="vendor" id={vendor.id} summary={vendor.rating} {...{account,signIn}} />
    <section className="subsection">
      <h2>{t('Vendor listings')}</h2>
      <Paged route="listings" query={{vendor:vendor.id}} revision={revision} empty="No listings here yet."
        render={items=><ul className="listing-list">{items.map(item=><li key={item.id}><article>
          {item.cover && <ListingPhoto photo={item.cover}/>}
          <p className="muted">{t(item.market)} / {categoryLabel(item.category,item.category_template,locale)}</p>
          <h3><a href={listingPath(item.id)} onClick={event=>{
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            openListing(item.id);
          }}>{item.title}</a></h3>
          <p className="listing-meta"><strong>{price(item,locale)}</strong><span>{t(item.condition)}</span></p>
          <CartButton item={item} cart={cart}/>
        </article></li>)}</ul>} />
    </section>
  </article>;
}
