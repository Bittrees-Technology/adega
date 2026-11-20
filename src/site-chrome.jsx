import React,{useEffect,useRef} from 'react';
import {LocationMenu} from './location-menu.jsx';
import {useLocale} from './locale.jsx';
import {privacyPath} from '../shared/privacy.mjs';
import {termsPath} from '../shared/terms.mjs';
import {moderationPath,reportPath} from '../shared/report-routes.mjs';
import {originsPath,vendorPath} from '../shared/public-routes.mjs';

export function SiteHeader({view,account,access,cartCount,go,signIn,signOut,place,onLocation,homeHref}) {
  const {locale,t} = useLocale();
  const tools = useRef(null);
  const savedCount = cartCount > 0 ? new Intl.NumberFormat(locale).format(cartCount) : '';
  function closeMenu(focus = false) {
    const open = tools.current?.querySelector('details[open]');
    if (!open) return;
    open.open = false;
    if (focus) open.querySelector('summary')?.focus();
  }
  useEffect(() => {
    function dismissOutside(event) {
      const path = event.composedPath();
      tools.current?.querySelectorAll('details[open]').forEach(menu => {
        if (!path.includes(menu)) menu.open = false;
      });
    }
    const events = ['pointerdown','click','focusin'];
    for (const type of events) document.addEventListener(type,dismissOutside,true);
    return () => {
      for (const type of events) document.removeEventListener(type,dismissOutside,true);
    };
  },[]);
  function navigate(next) {
    closeMenu(true);
    go(next);
  }
  return <header className="masthead">
    <div className="masthead-inner">
      <a className="wordmark" id="site-top" href={homeHref} aria-label={t('Adega home')}><Brand /></a>
      <nav className="primary-nav" aria-label={t('Main navigation')}>
        <button type="button" onClick={()=>navigate('cart')} aria-current={view==='cart'?'page':undefined}
          aria-label={t('Saved items')+(savedCount ? ` (${savedCount})` : '')} title={t('Saved items')}>
          <span className="header-wide-label">{t('Saved items')}</span><span className="header-short-label">{t('Saved')}</span>
          <span className="header-saved-icon" aria-hidden="true">☆</span>
          {savedCount&&<span className="header-saved-count" aria-hidden="true">{savedCount}</span>}
        </button>
      </nav>
      <div className="header-tools" ref={tools} onKeyDown={event=>{
        if (event.key==='Escape' && event.target.closest('details[open]')) {
          event.preventDefault();
          closeMenu(true);
        }
      }}>
        <LocationMenu place={place} onChange={onLocation} close={closeMenu}/>
        {account ? <details className="header-menu" name="header-menu">
          <summary>{t('Account')}</summary>
          <div className="header-menu-content">
            <button type="button" onClick={()=>navigate('inbox')}
              aria-current={view==='inbox'?'page':undefined}>{t('Inbox')}</button>
            {account.seller_name&&account.vendor_id&&<a href={vendorPath(account.vendor_id)}>{t('My seller profile')}</a>}
            <a href="/?seller=listings" aria-current={view==='sell'?'page':undefined} onClick={event=>{
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
              event.preventDefault();
              navigate('sell');
            }}>{t('Sell wine')}</a>
            {access?.moderation&&<a href={moderationPath} aria-current={view==='moderate'?'page':undefined} onClick={event=>{
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
              event.preventDefault();
              navigate('moderate');
            }}>{t('Moderation')}</a>}
            {access?.admin&&<button type="button" onClick={()=>navigate('roles')}>{t('Manage roles')}</button>}
            <button type="button" onClick={()=>navigate('settings')} aria-current={view==='settings'?'page':undefined}>{t('Settings')}</button>
            <button type="button" onClick={()=>navigate('agent-access')} aria-current={view==='agent-access'?'page':undefined}>{t('Agent access')}</button>
            <button type="button" onClick={()=>{closeMenu(true);void signOut();}}>{t('Sign out')}</button>
          </div>
        </details> :
          <button type="button" className="primary" onClick={()=>{closeMenu();signIn();}}>{t('Sign in')}</button>
        }
      </div>
    </div>
  </header>;
}

export function SiteFooter({homeHref,appearanceHref}) {
  const {t} = useLocale();
  function toTop() {
    document.getElementById('site-top')?.focus({preventScroll:true});
    window.scrollTo(0,0);
  }
  return <footer className="site-footer">
    <div className="site-footer-inner">
      <a className="footer-wordmark" href={homeHref} aria-label={t('Adega home')}><Brand /></a>
      <nav className="footer-links" aria-label={t('Footer navigation')}>
        <a href={originsPath}>{t('Wine origins')}</a>
        <a href={termsPath}>{t('Terms')}</a>
        <a href={privacyPath}>{t('Privacy')}</a>
        <a href={appearanceHref}>{t('Appearance')}</a>
        <a href={reportPath}>{t('Report a problem')}</a>
      </nav>
      <button type="button" className="footer-top" aria-label={t('Back to top')} title={t('Back to top')} onClick={toTop}>
        <span aria-hidden="true">↑</span>
      </button>
    </div>
  </footer>;
}

function Brand() {
  return <><img src="/favicon.svg" width="24" height="24" alt="" />Adega</>;
}
