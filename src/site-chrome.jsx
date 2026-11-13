import React,{useEffect,useRef} from 'react';
import {LanguageSelect,useLocale} from './locale.jsx';

function visitHome(event,go) {
  if (event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
  event.preventDefault();
  go('browse');
}

export function SiteHeader({view,account,access,cartCount,go,signIn,signOut}) {
  const {locale,t} = useLocale();
  const menu = useRef(null);
  const trigger = useRef(null);
  function closeMenu(focus = false) {
    if (!menu.current?.open) return;
    menu.current.open = false;
    if (focus) trigger.current?.focus();
  }
  useEffect(() => {
    function outside(event) {
      if (menu.current?.open&&!menu.current.contains(event.target)) menu.current.open=false;
    }
    document.addEventListener('pointerdown',outside);
    return () => document.removeEventListener('pointerdown',outside);
  },[]);
  function navigate(next) {
    closeMenu(true);
    go(next);
  }
  return <header className="masthead">
    <div className="masthead-inner">
      <a className="wordmark" id="site-top" href="/" onClick={event=>visitHome(event,navigate)}><Brand /></a>
      <nav className="primary-nav" aria-label={t('Main navigation')}>
        <button type="button" onClick={()=>navigate('browse')} aria-current={view==='browse'?'page':undefined}>{t('Browse')}</button>
        <button type="button" onClick={()=>navigate('cart')} aria-current={view==='cart'?'page':undefined}>
          {t('Cart')}{cartCount>0&&' ('+new Intl.NumberFormat(locale).format(cartCount)+')'}
        </button>
      </nav>
      <div className="header-tools">
        {account ? <button type="button" className="header-inbox" onClick={()=>navigate('inbox')}
          aria-current={view==='inbox'?'page':undefined}>{t('Inbox')}</button> :
          <div className="header-signin">
            <button type="button" className="primary" onClick={()=>{closeMenu();signIn();}}>{t('Sign in')}</button>
            <button type="button" className="header-sell" onClick={()=>navigate('sell')}
              aria-current={view==='sell'?'page':undefined}>{t('Sell')}</button>
          </div>}
        <details className="header-menu" ref={menu} onKeyDown={event=>{
          if(event.key==='Escape'){event.preventDefault();closeMenu(true);}
        }}>
          <summary ref={trigger}>{t(account?'Account':'Language')}</summary>
          <div className="header-menu-content">
            <LanguageSelect onChange={()=>closeMenu(true)}/>
            {account&&<>
              <button type="button" onClick={()=>navigate('sell')}
                aria-current={view==='sell'?'page':undefined}>{t('Sell')}</button>
              {access?.moderation&&<button type="button" onClick={()=>navigate('moderate')}>{t('Moderation')}</button>}
              {access?.admin&&<button type="button" onClick={()=>navigate('roles')}>{t('Manage roles')}</button>}
              <button type="button" onClick={()=>{closeMenu(true);void signOut();}}>{t('Sign out')}</button>
            </>}
          </div>
        </details>
      </div>
    </div>
  </header>;
}

export function SiteFooter({go}) {
  const {t} = useLocale();
  function toTop() {
    document.getElementById('site-top')?.focus({preventScroll:true});
    window.scrollTo(0,0);
  }
  return <footer className="site-footer">
    <div className="site-footer-inner">
      <a className="footer-wordmark" href="/" onClick={event=>visitHome(event,go)}><Brand /></a>
      <button type="button" onClick={toTop}>{t('Back to top')} <span aria-hidden="true">↑</span></button>
    </div>
  </footer>;
}

function Brand() {
  return <><img src="/favicon.svg" width="24" height="24" alt="" />Kioski</>;
}
