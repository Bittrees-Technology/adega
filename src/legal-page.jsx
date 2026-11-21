import React from 'react';
import {footerHref} from '../shared/footer-links.mjs';
import {termsContactUrl, termsIntro, termsPath, termsSections, termsTitle} from '../shared/terms.mjs';
import {privacyIntro, privacyPath, privacySections, privacyTitle} from '../shared/privacy.mjs';
import {reportPath} from '../shared/report-routes.mjs';
import {useLocale} from './locale.jsx';

export function LegalPage({privacy}) {
  const {title,intro,sections,languageNote} = privacy ? {
    title:privacyTitle,intro:privacyIntro,sections:privacySections,languageNote:'The privacy notice is available in English.'
  } : {
    title:termsTitle,intro:termsIntro,sections:termsSections,languageNote:'The terms are available in English.'
  };
  const {locale,t} = useLocale();
  return <article className="panel terms-page">
    <h1>{t(title)}</h1>
    {locale!=='en' && <p className="muted">{t(languageNote)}</p>}
    <div lang="en">
      <p>{intro}</p>
      <nav aria-label="On this page">
        <ul>{sections.map(({id,title})=><li key={id}><a href={'#'+id}>{title}</a></li>)}</ul>
      </nav>
      {sections.map(({id,title,paragraphs})=><section key={id} id={id} className="subsection">
        <h2>{title}</h2>
        {paragraphs.map(paragraph=><p key={paragraph}>{paragraph}</p>)}
      </section>)}
      <p><a href={termsContactUrl}>Contact Bittrees</a>{privacy
        ? ' for privacy questions or to request access, correction, or deletion.'
        : ' for questions or legal notices.'}</p>
    </div>
    {!privacy && <p><a href={footerHref(reportPath,locale)}>{t('Report a listing or seller')}</a></p>}
    <p><a href={footerHref(privacy ? termsPath : privacyPath,locale)}>{t(privacy ? termsTitle : privacyTitle)}</a></p>
  </article>;
}
