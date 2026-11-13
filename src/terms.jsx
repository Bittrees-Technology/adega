import React from 'react';
import {termsContactUrl, termsIntro, termsSections, termsTitle} from '../shared/terms.mjs';
import {useLocale} from './locale.jsx';

export function Terms() {
  const {locale,t} = useLocale();
  return <article className="panel terms-page" lang="en">
    <h1>{termsTitle}</h1>
    {locale!=='en' && <p className="muted" lang={locale}>{t('The terms are available in English.')}</p>}
    <p>{termsIntro}</p>
    <nav aria-label="On this page">
      <ul>{termsSections.map(({id,title})=><li key={id}><a href={'#'+id}>{title}</a></li>)}</ul>
    </nav>
    {termsSections.map(({id,title,paragraphs})=><section key={id} id={id} className="subsection">
      <h2>{title}</h2>
      {paragraphs.map(paragraph=><p key={paragraph}>{paragraph}</p>)}
    </section>)}
    <p><a href={termsContactUrl}>Contact Bittrees</a> for questions or legal notices.</p>
  </article>;
}
