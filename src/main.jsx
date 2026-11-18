import React, {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {LoginPanel, EmailSignIn, EthereumSignIn} from './shared/login/LoginPanel.jsx';
import {useSharedSignIn} from '../shared/sso/useSharedSignIn.jsx';
import {ActionForm, api, Paged, path, price, Search, useResource} from './client.jsx';
import {LocaleProvider, useLocale} from './locale.jsx';
import {categoryLabel, categoryTemplates} from '../shared/category-templates.mjs';
import {ListingContactOptions, SellerContactSettings} from './seller-contact.jsx';
import {ListingPhoto, ListingTags, ListingWorkspace} from './listing-workspace.jsx';
import {FlagListing, ListingReports} from './listing-moderation.jsx';
import {RoleManagement} from './role-management.jsx';
import {BuyerCart, CartButton, useBuyerCart} from './buyer-cart.jsx';
import {ForwardingSettings,SellerChatControls,SpamReports} from './chat-safety.jsx';
import {SiteFooter,SiteHeader} from './site-chrome.jsx';
import {Rating, Vendor} from './vendor.jsx';
import {listingPath,marketPath,publicRoute,vendorPath} from '../shared/public-routes.mjs';
import {LegalPage} from './legal-page.jsx';
import {privacyPath,privacyTitle} from '../shared/privacy.mjs';
import {termsPath} from '../shared/terms.mjs';
import {marketGroups,countryCodes} from '../shared/market-directory.mjs';
import {LocationFields,LocationLabel} from './location-fields.jsx';
import {MarketDirectory} from './market-directory.jsx';
import './style.css';

function SignIn({methods, onSignIn}) {
  const {locale, t} = useLocale();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const sso = useResource('sso/status');
  async function run(action) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try { await action(); }
    catch (error) { setNotice(error.message); }
    finally { setBusy(false); }
  }
  const emailControl = methods.email ? <EmailSignIn {...{email, code, challenge, busy, t}}
    onEmailChange={setEmail} onCodeChange={setCode}
    onReset={() => {setChallenge(''); setCode(''); setNotice('');}}
    onSubmit={event => {
      event.preventDefault();
      run(async () => {
        if (challenge) {
          await api('auth/verify-email', {data: {challenge, code}});
          onSignIn();
        } else {
          const result = await api('auth/email', {data: {email, locale}});
          setChallenge(result.challenge);
          setNotice('Check your email for a verification code.');
        }
      });
    }} /> : null;
  const wallet = methods.wallet ? <EthereumSignIn t={t} busy={busy} onClick={() => run(async () => {
    const provider = window.ethereum;
    if (!provider?.request) throw Error('Open Kioski in a browser with an Ethereum wallet.');
    const [address] = await provider.request({method: 'eth_requestAccounts'});
    if (!address) throw Error('Select an account in your wallet.');
    const [{signInProof}, challenge] = await Promise.all([
      import('./wallet-sign-in.mjs'), api('auth/nonce', {data: {}})
    ]);
    await api('auth/wallet', {data: await signInProof(provider, address, challenge)});
    onSignIn();
  })} /> : null;
  const returnTo = location.pathname + location.search;
  const shared = sso.result?.configured ? <p><a href={path('/api/sso/start', {mode: 'resume', return_to: returnTo})}>
    {t('Continue with Bittrees')}</a></p> : null;
  return <LoginPanel product="Kioski" t={t} email={emailControl} wallet={wallet}
    description={t(emailControl && wallet ? 'Use your email address or Ethereum wallet.' : wallet ? 'Use your Ethereum wallet.' :
      emailControl ? 'Use your email address.' : 'Use a shared Bittrees session.')}
    notice={notice ? <span role="status">{t(notice)}</span> : null}
    footer={<>{shared}<p>{t('Your first sign-in creates a buyer account. You can add a seller profile when you’re ready to list goods.')}</p>
      <p><a href={privacyPath}>{t(privacyTitle)}</a></p>
      {!emailControl && !wallet && !shared && <p>{t('Account sign-in is currently unavailable.')}</p>}</>} />;
}

function MarketPicker({market, select, owned = false, revision}) {
  const {t} = useLocale();
  const [search, setSearch] = useState('');
  return <div className="picker">
    {market ? <div className="selected-market"><p><strong>{market.name}</strong></p><p>{market.description}</p>
      {!owned && <a href={marketPath(market.slug)}>{t('Market page')}</a>}
      <button type="button" onClick={() => select(null)}>{t('Change market')}</button></div> :
      <>{!owned && <Search label={t('Find a market')} onSearch={setSearch} />}
        <Paged key={search} route={owned ? 'my-markets' : 'markets'} query={{q: search}} cursor="after" revision={revision}
          empty={owned ? 'Create a market to add its first category.' : 'No markets match.'} render={items =>
            <ul className="market-list">{items.map(item => <li key={item.id}>
              <button type="button" onClick={() => select(item)}>{item.name}</button>
              <span>{item.description}</span><LocationLabel country={item.country} city={item.city}/>
            </li>)}</ul>} />
      </>}
  </div>;
}

function CategoryPicker({market, category, select, revision}) {
  const {locale, t} = useLocale();
  if (!market) return null;
  if (category) return <p><strong>{categoryLabel(category.name, category.template_key, locale)}</strong> <button type="button" onClick={() => select(null)}>{t('Change category')}</button></p>;
  return <Paged key={market.id} route="categories" query={{market: market.id}} cursor="after" revision={revision}
    empty="This market has no categories yet." render={items => <ul className="tags" aria-label={t('Categories')}>
      {items.map(item => <li key={item.id}><button type="button" onClick={() => select(item)}>{categoryLabel(item.name, item.template_key, locale)}</button></li>)}</ul>} />;
}

function Browse({open, revision, cart}) {
  const {locale, t} = useLocale();
  const [address, setAddress] = useState(() => publicRoute(location).market);
  const selected = useResource(address ? path('market', {slug: address}) : null);
  const [picked, setPicked] = useState(null);
  const market = picked || selected.result;
  const [category, setCategory] = useState(null);
  const initial=new URLSearchParams(location.search);
  const rawCountry=(initial.get('country')||'').toUpperCase();
  const initialCountry=countryCodes.includes(rawCountry)?rawCountry:'';
  const initialCity=initialCountry?(initial.get('city')||'').trim().slice(0,100):'';
  const [template,setTemplate]=useState(()=>Object.hasOwn(categoryTemplates,initial.get('template'))?initial.get('template'):'');
  const [search, setSearch] = useState('');
  const [country,setCountry]=useState(initialCountry);
  const [city,setCity]=useState(initialCity);
  const [place,setPlace]=useState(()=>({country:initialCountry,city:initialCity}));
  const [group,setGroup]=useState(()=>Object.hasOwn(marketGroups,initial.get('group'))?initial.get('group'):'');
  const [marketSearch,setMarketSearch]=useState('');
  const [locationOpen,setLocationOpen]=useState(Boolean(initialCountry));
  const directoryHeading=useRef(null);
  const listingHeading=useRef(null);
  function focusBrowse(target){
    requestAnimationFrame(()=>{target.current?.focus();target.current?.scrollIntoView({block:'start'});});
  }
  function selectionUrl(value=template,locationFilter=place,marketValue=market,groupValue=group){
    const query=new URLSearchParams();
    if(locationFilter.country)query.set('country',locationFilter.country);
    if(locationFilter.city)query.set('city',locationFilter.city);
    if(value&&!marketValue)query.set('template',value);
    if(groupValue)query.set('group',groupValue);
    return (marketValue?marketPath(marketValue.slug):'/')+(query.size?'?'+query:'');
  }
  function selectMarket(value) {
    history.replaceState(null,'',selectionUrl('',place,value));
    setAddress(null);setPicked(value);setCategory(null);setTemplate('');
    focusBrowse(value?listingHeading:directoryHeading);
  }
  function selectTemplate(value){
    setAddress(null);setPicked(null);setCategory(null);setTemplate(value);
    history.replaceState(null,'',selectionUrl(value,place,null)+'#listings');
    focusBrowse(listingHeading);
  }
  return <>
    <section className="market-directory" id="market-directory">
      <header className="directory-heading"><h1 ref={directoryHeading} tabIndex={-1}>{t('Markets')}</h1>
        <a href="#listings">{t('Latest listings')}</a>
      </header>
      <details className="location-filter-panel" open={locationOpen} onToggle={event=>setLocationOpen(event.currentTarget.open)}>
        <summary>{t('Location')} <LocationLabel country={place.country} city={place.city}/></summary>
      <form className="directory-filters" onSubmit={event=>{
        event.preventDefault();
        const next={country,city:city.trim()};
        setPlace(next);
        history.replaceState(null,'',selectionUrl(template,next));
      }}>
        <LocationFields {...{country,city}} onCountry={value=>{setCountry(value);setCity('');}} onCity={setCity}/>
        <button type="submit">{t('Apply location')}</button>
        {(place.country||place.city)&&<button type="button" onClick={event=>{
          event.currentTarget.form.elements.namedItem('country')?.focus();
          setCountry('');setCity('');setPlace({country:'',city:''});
          history.replaceState(null,'',selectionUrl(template,{country:'',city:''}));
        }}>{t('Clear location')}</button>}
      </form>
      </details>
      {!market&&<div className="directory-tools">
        <Search label={t('Find a market')} onSearch={setMarketSearch}/>
        <label>{t('Market group')}<select aria-label={t('Market group')} value={group} onChange={event=>{
          const next=event.target.value;
          const nextTemplate=next&&!marketGroups[next].categories.includes(template)?'':template;
          setGroup(next);setTemplate(nextTemplate);
          history.replaceState(null,'',selectionUrl(nextTemplate,place,market,next));
        }}>
          <option value="">{t('All groups')}</option>
          {Object.entries(marketGroups).map(([key,value])=><option key={key} value={key}>{t(value.label)}</option>)}
        </select></label>
      </div>}
      {selected.error&&<p role="alert">{t(selected.error)}</p>}
      {market ? <div className="selected-market"><h2>{market.name}</h2><p>{market.description}</p>
        <LocationLabel country={market.country} city={market.city}/>
        <button type="button" onClick={()=>selectMarket(null)}>{t('All markets')}</button>
      </div> : <MarketDirectory filters={{...place,group,q:marketSearch}} revision={revision}
        selectedTemplate={template} categoryHref={value=>selectionUrl(value,place,null)+'#listings'}
        {...{selectTemplate,selectMarket}}/>}
    </section>
    <section className="listings directory-listings" id="listings">
      <h2 ref={listingHeading} tabIndex={-1}>{category ? categoryLabel(category.name, category.template_key, locale) :
        market?.name || categoryTemplates[template]?.[locale] || t('Latest listings')}</h2>
      {(place.country||group)&&<div className="browse-context">
        <LocationLabel country={place.country} city={place.city}/>
        {group&&<span>{t(marketGroups[group]?.label||'All groups')}</span>}
        <a href="#market-directory" onClick={event=>{event.preventDefault();focusBrowse(directoryHeading);}}>{t('Change filters')}</a>
      </div>}
      <div className="browse-controls">
        <Search label={t('Search listings')} maxLength={120} onSearch={setSearch}/>
        {market ? <CategoryPicker market={market} category={category} select={setCategory} revision={revision}/> :
          <label>{t('Goods categories')}<select value={template} onChange={event=>selectTemplate(event.target.value)}>
            <option value="">{t('All categories')}</option>
            {Object.entries(categoryTemplates).map(([key,labels])=><option key={key} value={key}>{labels[locale]}</option>)}
          </select></label>}
      </div>
        <Paged key={[market?.id, category?.id, template, search,place.country,place.city,group].join('/')} route="listings" revision={revision}
          query={{market: market?.id, category: category?.id, template:market?null:template, q: search,...place,group}}
          empty="No listings here yet." render={items => <ul className="listing-list">
            {items.map(item => <li key={item.id}><article>
              {item.cover && <ListingPhoto photo={item.cover} />}
              <p className="muted">{item.market} / {categoryLabel(item.category, item.category_template, locale)}</p>
              <h3><a href={listingPath(item.id)} onClick={event => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault(); open(item.id);
              }}>{item.title}</a></h3>
              <p className="description">{item.description}</p>
              <ListingTags tags={item.tags}/>
              <p className="listing-meta"><strong>{price(item, locale)}</strong><span>{t(item.condition)}</span></p>
              <LocationLabel country={item.country} city={item.city}/><CartButton item={item} cart={cart}/>
            </article></li>)}
          </ul>} />
    </section>
  </>;
}

function Listing({listing, account, signIn, openThread, changed, cart, canFlag, openVendor}) {
  const {locale, t} = useLocale();
  const {result: item, error} = useResource(path('listing', {id: listing}));
  const [messageId] = useState(() => crypto.randomUUID());
  const [flagged, setFlagged] = useState(false);
  const chat = useRef(null);
  useEffect(() => {
    if (item&&location.hash==='#chat') {
      chat.current?.focus({preventScroll:true});
      chat.current?.scrollIntoView({block:'start'});
    }
  },[item,account]);
  if (error) return <p role="alert">{t(error)}</p>;
  if (flagged) return <p className="panel" role="status">{t('Listing hidden pending review.')}</p>;
  if (!item) return <p role="status">{t('Loading listing…')}</p>;
  return <article className="panel">
    <p className="muted">{item.market} / {categoryLabel(item.category, item.category_template, locale)}</p>
    <h1>{item.title}</h1>
    <p className="listing-meta"><strong>{price(item, locale)}</strong><span>{t(item.condition)}</span></p>
    {item.photos?.length>0 && <div className="listing-gallery">{item.photos.map(photo=><ListingPhoto key={photo.id} photo={photo} size="detail"/>)}</div>}
    <p className="description">{item.description}</p>
    <ListingTags tags={item.tags}/>
    <p><LocationLabel country={item.country} city={item.city}/></p>
    {item.pickup_area&&<p>{t('Pickup area')} {item.pickup_area}</p>}
    {item.shipping&&<p>{t('Shipping available')}</p>}
    <p>{t('Listed by')} <strong>{item.seller_name}</strong></p>
    <div className="listing-actions">
      <CartButton item={item} cart={cart}/>
      {item.vendor_id&&<a className="profile-link" href={vendorPath(item.vendor_id)} onClick={event=>{
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        openVendor(item.vendor_id);
      }}>{t('View seller profile')}</a>}
    </div>
    <section className="subsection" id="chat" ref={chat} tabIndex={-1}>
      <h2>{t('Kioski Chat')}</h2>
      {account ? <><ActionForm button="Send message" onSubmit={async data => {
        const value = await api('contact', {data: {listing, messageId, message: data.message}});
        changed(); openThread(value.thread_id);
      }}>
        <label>{t('Your message')}<textarea name="message" required minLength={2} maxLength={2000} rows={4} /></label>
        <p className="muted">{t('Your message goes to the seller’s Kioski inbox.')}</p>
      </ActionForm>
        <ListingContactOptions listing={listing} title={item.title} />
      </> : <button type="button" className="primary" onClick={signIn}>{t('Sign in to contact seller')}</button>}
    </section>
    <Rating type="listing" id={listing} summary={item.rating} {...{account,signIn}} />
    {account&&canFlag&&<FlagListing listing={listing} onFlagged={()=>setFlagged(true)}/>}
  </article>;
}

function MarketForm({onSave,item}) {
  const {t} = useLocale();
  const [country,setCountry]=useState(item?.country||'');
  const [city,setCity]=useState(item?.city||'');
  return <ActionForm button={item?'Save market':'Create market'} complete={item?'Market saved.':'Market created.'}
    onSubmit={async (data,form)=>{
      const created=await api(item?'update-market':'markets',{data:{...data,country,city,...(item&&{id:item.id,version:item.version})}});
      if(!item){form.reset();setCountry('');setCity('');}
      onSave(created);
    }}>
    <label>{t('Market name')}<input name="name" required minLength={2} maxLength={80} defaultValue={item?.name||''}/></label>
    {!item&&<label>{t('Market address')}<input name="slug" required maxLength={48} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder={t('vintage-tools')}/></label>}
    <label>{t('Description')}<textarea name="description" required minLength={2} maxLength={500} rows={3} defaultValue={item?.description||''}/></label>
    <label>{t('Market group')}<select aria-label={t('Market group')} name="market_group" defaultValue={item?.market_group||'other'}>
      {Object.entries(marketGroups).map(([key,group])=><option key={key} value={key}>{t(group.label)}</option>)}
    </select></label>
    <LocationFields {...{country,city}} empty="No location" onCountry={value=>{setCountry(value);setCity('');}} onCity={setCity}/>
    <p className="muted">{t('Location is optional and public. Listings use the market location unless a seller specifies another.')}</p>
  </ActionForm>;
}

function CategoryForm({market, onSave}) {
  const {locale, t} = useLocale();
  const [template, setTemplate] = useState('');
  return <ActionForm button="Add category" complete="Category created." onSubmit={async (data, form) => {
    const created = await api('categories', {data: {market, ...(template ? {template} : {name: data.name})}});
    form.reset();
    setTemplate('');
    onSave(created);
  }}>
    <label>{t('Category type')}<select value={template} onChange={event => setTemplate(event.target.value)}>
      <option value="">{t('Custom category')}</option>
      <optgroup label={t('Suggested categories')}>
        {Object.entries(categoryTemplates).map(([key, labels]) =>
          <option key={key} value={key}>{labels[locale]}</option>)}
      </optgroup>
    </select></label>
    {!template && <label>{t('Category name')}<input name="name" required minLength={2} maxLength={80} /></label>}
  </ActionForm>;
}

function ListingPlacement({market, category, selectMarket, selectCategory, locked}) {
  const {t, locale} = useLocale();
  const {result: owned} = useResource(market ? path('my-markets', {id: market.id}) : null);
  const canAddCategory = owned?.items.some(item => item.id === market?.id);
  return <fieldset className="listing-fields" disabled={locked}>
    <legend>{t('Market and category')}</legend>
    <details open={!market || !category}>
      <summary>{market && category ? market.name + ' / ' + categoryLabel(category.name, category.template_key, locale) : t('Choose market and category')}</summary>
      <MarketPicker market={market} select={selectMarket} />
      {!market && <details><summary>{t('Create a market')}</summary><MarketForm onSave={selectMarket} /></details>}
      <CategoryPicker market={market} category={category} select={selectCategory} />
      {canAddCategory && !category && <details><summary>{t('Add category')}</summary>
        <CategoryForm key={market.id} market={market.id} onSave={selectCategory} />
      </details>}
    </details>
  </fieldset>;
}

function Sell({account, revision, changed, enabled, ipfsPhotos, canVerifyEmail}) {
  const {t} = useLocale();
  const [section, setSection] = useState(()=>new URLSearchParams(location.search).get('seller')==='profile'?'profile':'listings');
  const [ownedMarket, setOwnedMarket] = useState(null);
  const profile = <section className="subsection"><h2>{t(account.seller_name ? 'Seller profile' : 'Create a seller profile')}</h2>
    <ActionForm button="Save vendor profile" onSubmit={async data => {await api('seller', {data}); changed();}}>
      <label>{t('Public seller name')}<input name="name" required minLength={2} maxLength={80} defaultValue={account.seller_name || ''} /></label>
      <label>{t('Public vendor bio')}<textarea name="bio" maxLength={500} rows={3} defaultValue={account.vendor_bio || ''}/></label>
    </ActionForm>
    {account.seller_name&&account.vendor_id&&<p><a className="profile-link" href={vendorPath(account.vendor_id)}>{t('View public profile')}</a></p>}
  </section>;
  return <section className="panel seller-desk">
    <h1>{t('Seller desk')}</h1>
    {account.seller_name ? <>
      <nav aria-label={t('Seller desk')} className="seller-nav">
        {[['listings','Your listings'],['profile','Seller profile'],['markets','Markets']].map(([key,label])=>
          <button type="button" key={key} aria-pressed={section===key} onClick={()=>setSection(key)}>{t(label)}</button>)}
      </nav>
      <div hidden={section!=='listings'}><ListingWorkspace {...{revision,changed,enabled,ipfsPhotos,ListingPlacement}}/></div>
      {section==='profile'&&<>{profile}<SellerContactSettings canVerifyEmail={canVerifyEmail}/></>}
      {section==='markets'&&<>
        <section className="subsection"><h2>{t('Create a market')}</h2>
          <MarketForm onSave={created => {setOwnedMarket(created); changed();}} />
        </section>
        <section className="subsection"><h2>{t('Add a category to your market')}</h2>
          <MarketPicker market={ownedMarket} select={setOwnedMarket} owned revision={revision} />
          {ownedMarket && <>
            <CategoryForm key={ownedMarket.id} market={ownedMarket.id} onSave={changed}/>
            <details className="subsection"><summary>{t('Edit market')}</summary>
              <MarketForm key={ownedMarket.id+'/'+ownedMarket.version} item={ownedMarket} onSave={value=>{setOwnedMarket(value);changed();}}/>
            </details>
          </>}
        </section>
      </>}
    </> : profile}
  </section>;
}

function Inbox({thread, openThread, revision, changed}) {
  const {locale, t} = useLocale();
  const [before, setBefore] = useState(null);
  const [messageId, setMessageId] = useState(() => crypto.randomUUID());
  const [reportMessage,setReportMessage] = useState(null);
  const {result, error, status} = useResource(thread ? path('thread', {id: thread, before}) : null, revision);
  return <section className="panel"><h1>{t('Inbox')}</h1>
    {!thread&&<ForwardingSettings/>}
    {!thread ? <Paged route="inbox" revision={revision} empty="You have no conversations yet."
      render={items => <ul className="plain-list">{items.map(item => <li key={item.id}>
        <button type="button" onClick={() => openThread(item.id)}>{item.title}</button>
        <span className="muted">{t(item.buying ? 'Buying' : 'Selling')}</span>
      </li>)}</ul>} /> : <>
      <button type="button" onClick={() => openThread(null)}>{t('All conversations')}</button>
      {error && <p role="alert">{t(error)}</p>}
      {status===404 && <div className="subsection">
        <p>{t('If you received this conversation on another account, sign in with that account.')}</p>
        <ActionForm button="Switch account" onSubmit={async () => {
          await api('auth/logout', {data: {}});
          window.location.reload();
        }}/>
      </div>}
      {!result && !error && <p role="status">{t('Loading conversation…')}</p>}
      {result && <>
        <h2>{result.title}</h2>
        <ul className="messages">{[...result.items].reverse().map(item => <li key={item.sequence} className={item.mine ? 'mine' : ''}>
          <span>{t(item.mine ? 'You' : result.buying ? 'Seller' : 'Buyer')}</span>
          <p>{item.body}</p>
          <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString(locale)}</time>
          {!result.buying&&!item.mine&&!result.reported&&<button type="button" className="report-message"
            onClick={()=>setReportMessage(item)}>{t('Report spam')}</button>}
        </li>)}</ul>
        {result.next && <button type="button" onClick={() => setBefore(result.next)}>{t('Older messages')}</button>}
        {before && <button type="button" onClick={() => setBefore(null)}>{t('Latest messages')}</button>}
        {result.blocked&&<p role="status">{t('Messaging is blocked for this conversation.')}</p>}
        {!result.blocked&&<ActionForm button="Send reply" complete="Message sent." onSubmit={async (data, form) => {
          await api('reply', {data: {...data, thread, messageId}}); form.reset();
          setBefore(null); setMessageId(crypto.randomUUID()); changed();
        }}>
          <label>{t('Reply')}<textarea name="message" required minLength={2} maxLength={2000} rows={3} /></label>
        </ActionForm>}
        {!result.buying&&<SellerChatControls {...{thread,result,changed,reportMessage}} clearReport={()=>setReportMessage(null)}/>}
      </>}
    </>}
  </section>;
}

function Moderation() {
  const {t} = useLocale();
  return <section className="panel"><h1>{t('Listing moderation')}</h1>
    <ListingReports/>
    <ActionForm button="Apply visibility decision" onSubmit={async data => {
      await api('moderate', {data: {id: data.id, hidden: data.action === 'hide', reason: data.reason}});
    }}>
      <label>{t('Listing ID')}<input name="id" required maxLength={36} /></label>
      <label>{t('Visibility')}<select name="action"><option value="hide">{t('Hide')}</option><option value="restore">{t('Restore')}</option></select></label>
      <label>{t('Reason')}<textarea name="reason" required minLength={2} maxLength={500} /></label>
    </ActionForm>
    <SpamReports/>
  </section>;
}

function routeView(query) {
  if (location.pathname === privacyPath || location.pathname === privacyPath + '/') return 'privacy';
  if (location.pathname === termsPath || location.pathname === termsPath + '/') return 'terms';
  return publicRoute(location).vendor ? 'vendor' : query.has('thread')?'inbox':query.has('cart')?'cart':query.has('seller')?'sell':'browse';
}

function App() {
  const {t} = useLocale();
  const [view, setView] = useState(() => routeView(new URLSearchParams(location.search)));
  const [vendor, setVendor] = useState(() => publicRoute(location).vendor);
  const [listing, setListing] = useState(() => publicRoute(location).listing);
  const [browseRevision, resetBrowse] = useState(0);
  const [thread, setThread] = useState(() => new URLSearchParams(location.search).get('thread'));
  const [revision, setRevision] = useState(0);
  const [sessionRevision, setSessionRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const [signInReturn, setSignInReturn] = useState('browse');
  const cart = useBuyerCart();
  const signInView = view!=='browse'&&view!=='cart'&&view!=='vendor'&&view!=='terms'&&view!=='privacy';
  const {result: session, error} = useResource('session', sessionRevision, true);
  const account = session?.account;
  const {result:roleAccess} = useResource(account && session.moderation ? 'roles/access' : null, sessionRevision);
  const changed = () => setRevision(previous => previous + 1);
  const refresh = () => setSessionRevision(previous => previous + 1);
  useSharedSignIn(sessionRevision, session !== null);

  useEffect(() => {
    const update = () => {
      const query = new URLSearchParams(location.search);
      setListing(publicRoute(location).listing);
      setVendor(publicRoute(location).vendor);
      setThread(query.get('thread'));
      setView(routeView(query));
      resetBrowse(value => value + 1);
    };
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, []);

  function go(next, item = null, chat = false) {
    const target = next==='vendor' ? vendorPath(item) : item ? (next==='inbox' ? '/?thread='+encodeURIComponent(item) : listingPath(item))+(chat?'#chat':'') :
      next==='cart'? '/?cart=1' : next==='sell' ? '/?seller=listings' : '/';
    if (location.pathname + location.search + location.hash !== target) history.pushState(null, '', target);
    setView(next);
    setListing(next==='browse'?item:null);
    setVendor(next==='vendor'?item:null);
    setThread(next==='inbox'?item:null);
    if (next==='browse'&&!item) resetBrowse(value => value + 1);
    window.scrollTo(0, 0);
  }
  function openThread(value) {go('inbox',value);}
  const signIn = () => {
    setSignInReturn(view==='inbox'&&thread ? 'inbox' : view==='vendor' ? 'vendor' : 'browse');
    setView('sign-in');
    window.scrollTo(0, 0);
  };
  async function signOut() {
    try {await api('auth/logout',{data:{}});go('browse');refresh();}
    catch(error) {setNotice(error.message);}
  }
  return <>
    <SiteHeader {...{view,account,go,signIn,signOut}} access={roleAccess} cartCount={cart.entries.length}/>
    <main>
      {notice && <p role="alert">{t(notice)}</p>}
      <p className={cart.notice?.visible?'cart-notice':'visually-hidden'} role="status">
        {cart.notice&&t(cart.notice.text)}
      </p>
      {view === 'browse' && (listing ? <>
        <button className="back" type="button" onClick={() => go('browse')}>{t('Back to listings')}</button>
        <Listing key={listing} openVendor={id=>go('vendor',id)} canFlag={session?.listingFlags} {...{listing, account, signIn, openThread, changed, cart}} />
      </> : <Browse key={browseRevision} open={id => go('browse', id)} revision={revision} cart={cart} />)}
      {(view==='terms'||view==='privacy')&&<LegalPage privacy={view==='privacy'}/>}
      {view==='vendor'&&vendor&&<Vendor key={vendor} id={vendor} openListing={id=>go('browse',id)} {...{account,signIn,cart,revision}} />}
      {view==='cart'&&<BuyerCart cart={cart} open={(id,chat)=>go('browse',id,chat)} browse={()=>go('browse')} revision={revision}/>}
      {signInView && !session && <p role="status">{t(error || 'Checking your account…')}</p>}
      {signInView && session && !account && <div className="sign-in"><SignIn methods={session.signIn}
        onSignIn={() => {if (view === 'sign-in') setView(signInReturn); refresh();}} /></div>}
      {view === 'sign-in' && account && <p>{t('You’re signed in.')} <button type="button" onClick={() => signInReturn==='vendor' ? go('vendor',vendor) : go('browse',listing)}>{t('Continue browsing')}</button></p>}
      {view === 'sell' && account && <Sell {...{account, revision, enabled:session.photos, ipfsPhotos:session.ipfsPhotos,
        canVerifyEmail:session.signIn.email, changed: () => {changed(); refresh();}}} />}
      {view === 'inbox' && account && <Inbox key={thread || 'inbox'} {...{thread, openThread, revision, changed}} />}
      {view === 'moderate' && account && (roleAccess?.moderation ? <Moderation /> :
        <p role="status">{t('Kioski catalog authority required')}</p>)}
      {view === 'roles' && account && <RoleManagement access={roleAccess} />}
    </main>
    <SiteFooter/>
  </>;
}

createRoot(document.getElementById('root')).render(<LocaleProvider><App /></LocaleProvider>);
