import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {getAddress, stringToHex} from 'viem';
import {createSiweMessage} from 'viem/siwe';
import {LoginPanel, EmailSignIn, EthereumSignIn} from './shared/login/LoginPanel.jsx';
import {useSharedSignIn} from '../shared/sso/useSharedSignIn.jsx';
import {ActionForm, api, Paged, path, price, Search, useResource} from './client.jsx';
import './style.css';

function SignIn({methods, onSignIn}) {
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
  const emailControl = methods.email ? <EmailSignIn {...{email, code, challenge, busy}}
    onEmailChange={setEmail} onCodeChange={setCode}
    onReset={() => {setChallenge(''); setCode(''); setNotice('');}}
    onSubmit={event => {
      event.preventDefault();
      run(async () => {
        if (challenge) {
          await api('auth/verify-email', {data: {challenge, code}});
          onSignIn();
        } else {
          const result = await api('auth/email', {data: {email}});
          setChallenge(result.challenge);
          setNotice('Check your email for a verification code.');
        }
      });
    }} /> : null;
  const wallet = methods.wallet ? <EthereumSignIn busy={busy} onClick={() => run(async () => {
    const provider = window.ethereum;
    if (!provider?.request) throw Error('Open Kioski in a browser with an Ethereum wallet.');
    const [address] = await provider.request({method: 'eth_requestAccounts'});
    if (!address) throw Error('Select an account in your wallet.');
    const challenge = await api('auth/nonce', {data: {}});
    const message = createSiweMessage({address: getAddress(address), domain: challenge.domain,
      uri: challenge.uri, version: '1', chainId: 1, nonce: challenge.nonce, issuedAt: new Date(challenge.issuedAt),
      statement: 'Sign in to Kioski.'});
    const signature = await provider.request({method: 'personal_sign', params: [stringToHex(message), address]});
    await api('auth/wallet', {data: {message, signature}});
    onSignIn();
  })} /> : null;
  const returnTo = location.pathname + location.search;
  const shared = sso.result?.configured ? <p><a href={path('/api/sso/start', {mode: 'resume', return_to: returnTo})}>
    Continue with Bittrees</a></p> : null;
  return <LoginPanel product="Kioski" email={emailControl} wallet={wallet}
    description={emailControl && wallet ? undefined : wallet ? 'Use your Ethereum wallet.' :
      emailControl ? 'Use your email address.' : 'Use a shared Bittrees session.'}
    notice={notice ? <span role="status">{notice}</span> : null}
    footer={<>{shared}<p>Your first sign-in creates a buyer account. You can add a seller profile when you’re ready to list goods.</p>
      {!emailControl && !wallet && !shared && <p>Account sign-in is currently unavailable.</p>}</>} />;
}

function MarketPicker({market, select, owned = false, revision}) {
  const [search, setSearch] = useState('');
  return <div className="picker">
    {market ? <div className="selected-market"><p><strong>{market.name}</strong></p><p>{market.description}</p>
      {!owned && <a href={'?market=' + market.slug}>Market page</a>}
      <button type="button" onClick={() => select(null)}>Change market</button></div> :
      <>{!owned && <Search label="Find a market" onSearch={setSearch} />}
        <Paged key={search} route={owned ? 'my-markets' : 'markets'} query={{q: search}} cursor="after" revision={revision}
          empty={owned ? 'Create a market to add its first category.' : 'No markets match.'} render={items =>
            <ul className="market-list">{items.map(item => <li key={item.id}>
              <button type="button" onClick={() => select(item)}>{item.name}</button>
              <span>{item.description}</span>
            </li>)}</ul>} />
      </>}
  </div>;
}

function CategoryPicker({market, category, select, revision}) {
  if (!market) return null;
  if (category) return <p><strong>{category.name}</strong> <button type="button" onClick={() => select(null)}>Change category</button></p>;
  return <Paged key={market.id} route="categories" query={{market: market.id}} cursor="after" revision={revision}
    empty="This market has no categories yet." render={items => <ul className="tags" aria-label="Categories">
      {items.map(item => <li key={item.id}><button type="button" onClick={() => select(item)}>{item.name}</button></li>)}</ul>} />;
}

function Browse({open, revision}) {
  const [address, setAddress] = useState(() => new URLSearchParams(location.search).get('market'));
  const selected = useResource(address ? path('market', {slug: address}) : null);
  const [picked, setPicked] = useState(null);
  const market = picked || selected.result;
  const [category, setCategory] = useState(null);
  const [search, setSearch] = useState('');
  function selectMarket(value) {
    history.replaceState(null, '', value ? '?market=' + value.slug : '/');
    setAddress(null);
    setPicked(value);
    setCategory(null);
  }
  return <>
    <section className="hero">
      <div className="hero-content"><h1>Find goods.<br />Meet the seller.</h1>
        <p>Browse independent markets and talk directly with the people selling what you’re looking for.</p></div>
      <div className="hero-note"><span>Market directory</span><p>Each market has its own categories. Browse them all or find a place to list your goods.</p></div>
    </section>
    <div className="browse">
      <aside className="directory" aria-label="Market directory">
        <h2>Markets</h2>
        {selected.error && <p role="alert">{selected.error}</p>}
        <MarketPicker market={market} select={selectMarket} revision={revision} />
        <CategoryPicker market={market} category={category} select={setCategory} revision={revision} />
      </aside>
      <section className="listings">
        <h2>{category?.name || market?.name || 'Latest listings'}</h2>
        <Search label="Search listings" maxLength={120} onSearch={setSearch} />
        <Paged key={[market?.id, category?.id, search].join('/')} route="listings" revision={revision}
          query={{market: market?.id, category: category?.id, q: search}}
          empty="No listings here yet." render={items => <ul className="listing-list">
            {items.map(item => <li key={item.id}><article>
              <p className="muted">{item.market} / {item.category}</p>
              <h3><a href={'?listing=' + item.id} onClick={event => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault(); open(item.id);
              }}>{item.title}</a></h3>
              <p className="description">{item.description}</p>
              <p className="listing-meta"><strong>{price(item)}</strong><span>{item.condition}</span></p>
            </article></li>)}
          </ul>} />
      </section>
    </div>
  </>;
}

function Listing({listing, account, signIn, openThread, changed}) {
  const {result: item, error} = useResource(path('listing', {id: listing}));
  const [messageId] = useState(() => crypto.randomUUID());
  if (error) return <p role="alert">{error}</p>;
  if (!item) return <p role="status">Loading listing…</p>;
  return <article className="panel">
    <p className="muted">{item.market} / {item.category}</p>
    <h1>{item.title}</h1>
    <p className="listing-meta"><strong>{price(item)}</strong><span>{item.condition}</span></p>
    <p className="description">{item.description}</p>
    <p>Listed by <strong>{item.seller_name}</strong></p>
    <section className="subsection">
      <h2>Contact seller</h2>
      {account ? <ActionForm button="Send message" onSubmit={async data => {
        const value = await api('contact', {data: {listing, messageId, message: data.message}});
        changed(); openThread(value.thread_id);
      }}>
        <label>Your message<textarea name="message" required minLength={2} maxLength={2000} rows={4} /></label>
        <p className="muted">Your message goes to the seller’s Kioski inbox.</p>
      </ActionForm> : <button type="button" className="primary" onClick={signIn}>Sign in to contact seller</button>}
    </section>
  </article>;
}

function ListingForm({current, market, category, onSave}) {
  const marketId = current?.market_id || market?.id;
  const categoryId = category?.id || current?.category_id;
  if (!marketId || !categoryId) return null;
  return <ActionForm button={current ? 'Save listing' : 'Publish listing'} complete="Listing saved."
    onSubmit={async (data, form) => {
      await api(current ? 'update-listing' : 'listings', {data: {
        ...data, market: marketId, category: categoryId, ...(current && {id: current.id, version: current.version})
      }});
      if (!current) form.reset();
      onSave();
    }}>
    <label>Title<input name="title" required minLength={2} maxLength={120} defaultValue={current?.title} /></label>
    <label>Description<textarea name="description" required minLength={2} maxLength={3000} rows={5} defaultValue={current?.description} /></label>
    <div className="fields">
      <label>Price<input name="price" inputMode="decimal" pattern="(0|[1-9][0-9]{0,9})(\.[0-9]{1,2})?" required defaultValue={current?.price} /></label>
      <label>Currency<select name="currency" defaultValue={current?.currency || 'EUR'}><option>EUR</option><option>USD</option><option>GBP</option></select></label>
      <label>Condition<select name="condition" defaultValue={current?.condition || 'used'}>
        <option value="used">Used</option><option value="new">New</option><option value="refurbished">Refurbished</option>
      </select></label>
    </div>
    {current && <label>Listing status<select name="status" defaultValue={current.status}>
      <option value="active">Active</option><option value="paused">Paused</option><option value="sold">Sold</option>
    </select></label>}
  </ActionForm>;
}

function Sell({account, revision, changed}) {
  const [market, setMarket] = useState(null);
  const [category, setCategory] = useState(null);
  const [ownedMarket, setOwnedMarket] = useState(null);
  const [editing, setEditing] = useState(null);
  const [editCategory, setEditCategory] = useState(null);
  return <section className="panel">
    <h1>Seller desk</h1>
    <section className="subsection"><h2>{account.seller_name ? 'Seller profile' : 'Create a seller profile'}</h2>
      <ActionForm button="Save seller name" onSubmit={async data => {await api('seller', {data}); changed();}}>
        <label>Public seller name<input name="name" required minLength={2} maxLength={80} defaultValue={account.seller_name || ''} /></label>
      </ActionForm>
    </section>
    {account.seller_name && <>
      <section className="subsection"><h2>Publish a listing</h2>
        <MarketPicker market={market} select={value => {setMarket(value); setCategory(null);}} revision={revision} />
        <CategoryPicker market={market} category={category} select={setCategory} revision={revision} />
        <ListingForm market={market} category={category} onSave={changed} />
      </section>
      <section className="subsection"><h2>Your listings</h2>
        <Paged route="my-listings" revision={revision} empty="You haven’t listed any goods yet."
          render={items => <ul className="plain-list">{items.map(item => <li key={item.id}>
            <strong>{item.title}</strong> <span className="muted">{item.moderated ? 'Hidden by moderation' : item.status}</span>
            {item.status !== 'sold' && <button type="button" onClick={() => {setEditing(item); setEditCategory(null);}}>Edit</button>}
          </li>)}</ul>} />
        {editing && <div className="subsection" key={editing.id}>
          <h3>Edit {editing.title}</h3>
          <button type="button" onClick={() => setEditing(null)}>Cancel edit</button>
          <details><summary>Change category</summary>
            <CategoryPicker market={{id: editing.market_id}} category={editCategory} select={setEditCategory} revision={revision} />
          </details>
          <ListingForm current={editing} category={editCategory} onSave={() => {setEditing(null); changed();}} />
        </div>}
      </section>
      <section className="subsection"><h2>Create a market</h2>
        <ActionForm button="Create market" complete="Market created." onSubmit={async (data, form) => {
          const created = await api('markets', {data}); setOwnedMarket(created); form.reset(); changed();
        }}>
          <label>Market name<input name="name" required minLength={2} maxLength={80} /></label>
          <label>Market address<input name="slug" required maxLength={48} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="vintage-tools" /></label>
          <label>Description<textarea name="description" required minLength={2} maxLength={500} rows={3} /></label>
        </ActionForm>
      </section>
      <section className="subsection"><h2>Add a category to your market</h2>
        <MarketPicker market={ownedMarket} select={setOwnedMarket} owned revision={revision} />
        {ownedMarket && <ActionForm button="Add category" complete="Category created." onSubmit={async (data, form) => {
          await api('categories', {data: {...data, market: ownedMarket.id}}); form.reset(); changed();
        }}><label>Category name<input name="name" required minLength={2} maxLength={80} /></label></ActionForm>}
      </section>
    </>}
  </section>;
}

function Inbox({thread, openThread, revision, changed}) {
  const [before, setBefore] = useState(null);
  const [messageId, setMessageId] = useState(() => crypto.randomUUID());
  const {result, error} = useResource(thread ? path('thread', {id: thread, before}) : null, revision);
  return <section className="panel"><h1>Inbox</h1>
    {!thread ? <Paged route="inbox" revision={revision} empty="You have no conversations yet."
      render={items => <ul className="plain-list">{items.map(item => <li key={item.id}>
        <button type="button" onClick={() => openThread(item.id)}>{item.title}</button>
        <span className="muted">{item.buying ? 'Buying' : 'Selling'}</span>
      </li>)}</ul>} /> : <>
      <button type="button" onClick={() => openThread(null)}>All conversations</button>
      {error && <p role="alert">{error}</p>}
      {!result && !error && <p role="status">Loading conversation…</p>}
      {result && <>
        <h2>{result.title}</h2>
        <ul className="messages">{[...result.items].reverse().map(item => <li key={item.sequence} className={item.mine ? 'mine' : ''}>
          <span>{item.mine ? 'You' : result.buying ? 'Seller' : 'Buyer'}</span>
          <p>{item.body}</p>
          <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString()}</time>
        </li>)}</ul>
        {result.next && <button type="button" onClick={() => setBefore(result.next)}>Older messages</button>}
        {before && <button type="button" onClick={() => setBefore(null)}>Latest messages</button>}
        <ActionForm button="Send reply" complete="Message sent." onSubmit={async (data, form) => {
          await api('reply', {data: {...data, thread, messageId}}); form.reset();
          setBefore(null); setMessageId(crypto.randomUUID()); changed();
        }}>
          <label>Reply<textarea name="message" required minLength={2} maxLength={2000} rows={3} /></label>
        </ActionForm>
      </>}
    </>}
  </section>;
}

function Moderation() {
  return <section className="panel"><h1>Listing moderation</h1>
    <ActionForm button="Apply visibility decision" onSubmit={async data => {
      await api('moderate', {data: {id: data.id, hidden: data.action === 'hide', reason: data.reason}});
    }}>
      <label>Listing ID<input name="id" required maxLength={36} /></label>
      <label>Visibility<select name="action"><option value="hide">Hide</option><option value="restore">Restore</option></select></label>
      <label>Reason<textarea name="reason" required minLength={2} maxLength={500} /></label>
    </ActionForm>
  </section>;
}

function App() {
  const [view, setView] = useState('browse');
  const [listing, setListing] = useState(() => new URLSearchParams(location.search).get('listing'));
  const [thread, setThread] = useState(null);
  const [revision, setRevision] = useState(0);
  const [sessionRevision, setSessionRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const {result: session, error} = useResource('session', sessionRevision, true);
  const account = session?.account;
  const changed = () => setRevision(previous => previous + 1);
  const refresh = () => setSessionRevision(previous => previous + 1);
  useSharedSignIn(sessionRevision, session !== null);

  useEffect(() => {
    const update = () => {setListing(new URLSearchParams(location.search).get('listing')); setView('browse');};
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, []);

  function go(next, item = null) {
    const target = item ? '?listing=' + item : '/';
    if (location.pathname + location.search !== (item ? '/' + target : '/')) history.pushState(null, '', target);
    setView(next); setListing(item);
    window.scrollTo(0, 0);
  }
  function openThread(value) {setThread(value); go('inbox');}
  const signIn = () => {setView('sign-in'); window.scrollTo(0, 0);};
  return <>
    <header className="masthead"><a className="wordmark" href="/" onClick={event => {event.preventDefault(); go('browse');}}>Kioski</a>
      <nav aria-label="Main navigation">
        <button type="button" onClick={() => go('browse')}>Browse</button>
        <button type="button" onClick={() => go('sell')}>Sell</button>
        {account && <button type="button" onClick={() => openThread(null)}>Inbox</button>}
        {account && session?.moderation && <button type="button" onClick={() => go('moderate')}>Moderation</button>}
        {account ? <button type="button" onClick={async () => {
          try {await api('auth/logout', {data: {}}); setThread(null); go('browse'); refresh();}
          catch (error) {setNotice(error.message);}
        }}>Sign out</button> : <button type="button" className="primary" onClick={signIn}>Sign in</button>}
      </nav>
    </header>
    <main>
      {notice && <p role="alert">{notice}</p>}
      {view === 'browse' && (listing ? <>
        <button className="back" type="button" onClick={() => go('browse')}>Back to listings</button>
        <Listing key={listing} {...{listing, account, signIn, openThread, changed}} />
      </> : <Browse open={id => go('browse', id)} revision={revision} />)}
      {view !== 'browse' && !session && <p role="status">{error || 'Checking your account…'}</p>}
      {view !== 'browse' && session && !account && <div className="sign-in"><SignIn methods={session.signIn}
        onSignIn={() => {if (view === 'sign-in') setView('browse'); refresh();}} /></div>}
      {view === 'sign-in' && account && <p>You’re signed in. <button type="button" onClick={() => go('browse', listing)}>Continue browsing</button></p>}
      {view === 'sell' && account && <Sell {...{account, revision, changed: () => {changed(); refresh();}}} />}
      {view === 'inbox' && account && <Inbox key={thread || 'inbox'} {...{thread, openThread, revision, changed}} />}
      {view === 'moderate' && account && session.moderation && <Moderation />}
    </main>
    <footer className="site-footer">Kioski <span>·</span> A Bittrees marketplace</footer>
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
