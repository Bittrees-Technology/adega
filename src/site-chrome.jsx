import React,{useEffect,useRef} from 'react';
import {LanguageOptions,useLocale} from './locale.jsx';
import {privacyPath,privacyTitle} from '../shared/privacy.mjs';
import {termsPath,termsTitle} from '../shared/terms.mjs';

export function SiteHeader({view,account,access,cartCount,go,signIn,signOut}) {
  const {locale,t} = useLocale();
  const tools = useRef(null);
  function closeMenu(focus = false) {
    const open = tools.current?.querySelector('details[open]');
    if (!open) return;
    open.open = false;
    if (focus) open.querySelector('summary')?.focus();
  }
  useEffect(() => {
    function outside(event) {
      const open = tools.current?.querySelector('details[open]');
      if (open && !open.contains(event.target)) open.open = false;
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
      <a className="wordmark" id="site-top" href="/" aria-label={t('Kioski home')}><Brand /></a>
      <nav className="primary-nav" aria-label={t('Main navigation')}>
        <button type="button" onClick={()=>navigate('browse')} aria-current={view==='browse'?'page':undefined}>{t('Browse')}</button>
        <button type="button" onClick={()=>navigate('cart')} aria-current={view==='cart'?'page':undefined}>
          {t('Cart')}{cartCount>0&&' ('+new Intl.NumberFormat(locale).format(cartCount)+')'}
        </button>
      </nav>
      <div className="header-tools" ref={tools} onKeyDown={event=>{
        if (event.key==='Escape' && event.target.closest('details[open]')) {
          event.preventDefault();
          closeMenu(true);
        }
      }}>
        {account ? <button type="button" className="header-inbox" onClick={()=>navigate('inbox')}
          aria-current={view==='inbox'?'page':undefined}>{t('Inbox')}</button> :
          <div className="header-signin">
            <button type="button" className="primary" onClick={()=>{closeMenu();signIn();}}>{t('Sign in')}</button>
            <button type="button" className="header-sell" onClick={()=>navigate('sell')}
              aria-current={view==='sell'?'page':undefined}>{t('Sell')}</button>
          </div>}
        <details className="header-menu" name="header-menu">
          <summary>{t('Language')}</summary>
          <div className="header-menu-content language-options">
            <LanguageOptions onChange={()=>closeMenu(true)}/>
          </div>
        </details>
        {account&&<details className="header-menu" name="header-menu">
          <summary>{t('Account')}</summary>
          <div className="header-menu-content">
            <button type="button" onClick={()=>navigate('sell')}
              aria-current={view==='sell'?'page':undefined}>{t('Sell')}</button>
            {access?.moderation&&<button type="button" onClick={()=>navigate('moderate')}>{t('Moderation')}</button>}
            {access?.admin&&<button type="button" onClick={()=>navigate('roles')}>{t('Manage roles')}</button>}
            <button type="button" onClick={()=>{closeMenu(true);void signOut();}}>{t('Sign out')}</button>
          </div>
        </details>}
      </div>
    </div>
  </header>;
}

export function SiteFooter() {
  const {t} = useLocale();
  function toTop() {
    document.getElementById('site-top')?.focus({preventScroll:true});
    window.scrollTo(0,0);
  }
  return <footer className="site-footer">
    <div className="site-footer-inner">
      <a className="footer-wordmark" href="/" aria-label={t('Kioski home')}><Brand /></a>
      <div className="footer-legal">
        <a href={termsPath}>{t(termsTitle)}</a>
        <a href={privacyPath}>{t(privacyTitle)}</a>
      </div>
      <button type="button" onClick={toTop}>{t('Back to top')} <span aria-hidden="true">↑</span></button>
    </div>
  </footer>;
}

function Brand() {
  return <><img src="/favicon.svg" width="24" height="24" alt="" />Kioski</>;
}
