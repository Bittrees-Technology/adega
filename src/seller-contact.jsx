import React, {useState} from 'react';
import {ActionForm, api, path, useResource} from './client.jsx';
import {useLocale} from './locale.jsx';
import {ContactEmailVerification} from './email-verification.jsx';
import {SellerChannelVerification} from './seller-verification.jsx';
import {socialProfileLink,socialProfiles} from '../shared/social-profiles.mjs';

const optionalChannels = [
  {key: 'whatsapp', label: 'WhatsApp', action: 'Open WhatsApp', field: 'WhatsApp number or link', placeholder: '+12025550123',
    link: (value, draft) => 'https://wa.me/' + value.slice(1) + '?text=' + encodeURIComponent(draft)},
  {key: 'telegram', label: 'Telegram', action: 'Open Telegram', field: 'Telegram username or link', placeholder: '@username',
    link: (value, draft) => 'https://t.me/' + value + '?text=' + encodeURIComponent(draft)},
  {key: 'signal', label: 'Signal', action: 'Open Signal', field: 'Signal username link', placeholder: 'https://signal.me/#eu/…',
    link: value => value},
  {key: 'wechat', label: 'WeChat', action: 'Copy WeChat ID', field: 'WeChat ID'},
  {key: 'sms', label: 'SMS', action: 'Text seller', field: 'SMS number', inputMode: 'tel', placeholder: '+12025550123',
    link: value => 'sms:' + value},
  ...Object.entries(socialProfiles).map(([key,{label,field,placeholder}])=>({
    key,label,action:{facebook:'Open Facebook',instagram:'Open Instagram',twitter:'Open X'}[key],
    field,placeholder,link:value=>socialProfileLink(key,value)
  }))
];

function ContactForm({initial,canVerifyEmail}) {
  const {t} = useLocale();
  const [saved, setSaved] = useState(initial);
  const [showVerification, setShowVerification] = useState(() => new URLSearchParams(location.search).has('contactStatus'));
  const email = saved.options.email;
  const hasOptionalLinks = optionalChannels.some(channel => saved.options[channel.key]);
  async function save(changes) {
    const options = {...saved.options, ...changes};
    setSaved(await api('seller-contact', {data:{version:saved.version, options}}));
  }
  return <>
    <p>{t('Kioski Chat is the default. To offer direct email, save an address and verify it. Only signed-in buyers can see it.')}</p>
    <ActionForm button="Save contact email" complete="Contact email saved." onSubmit={save}>
      <label>{t('Contact email')}
        <input name="email" defaultValue={initial.options.email || ''} maxLength={254}
          inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}/>
      </label>
    </ActionForm>
    {email && <div className="contact-email-status" key={email}>
      <p><strong>{email}</strong> · {t(saved.emailVerified ? 'Verified email' : 'Not shared until verified')}</p>
      {!saved.emailVerified && (canVerifyEmail ? <ContactEmailVerification purpose="seller" email={email}
        onVerified={verified => setSaved(current => current.options.email === verified ? {...current,emailVerified:true} : current)}/>
        : <p>{t('Email verification is unavailable.')}</p>)}
    </div>}
    <details className="contact-disclosure" open={showVerification} onToggle={event => setShowVerification(event.currentTarget.open)}>
      <summary>{t('Optional contact links')}</summary>
      <p>{t('Signed-in buyers can see these links on your listings. Clear a field and save to remove it.')}</p>
      <ActionForm button="Save contact options" complete="Contact options saved." onSubmit={save}>
        {optionalChannels.map(channel => <label key={channel.key}>{t(channel.field)}
          <input name={channel.key} defaultValue={initial.options[channel.key] || ''} maxLength={254}
            placeholder={channel.placeholder} inputMode={channel.inputMode} autoCapitalize="none" spellCheck={false}/>
        </label>)}
      </ActionForm>
      {hasOptionalLinks && <SellerChannelVerification key={saved.version} options={saved.options} enabled={showVerification}/>}
    </details>
  </>;
}

export function SellerContactSettings({canVerifyEmail}) {
  const {t} = useLocale();
  const [revision, setRevision] = useState(0);
  const {result, error} = useResource('seller-contact', revision);
  return <section className="subsection seller-contact-settings">
    <h2>{t('Seller contact options')}</h2>
    {error && <p role="alert" className="error">{t(error)}</p>}
    {!result && !error && <p role="status">{t('Loading…')}</p>}
    {result && <ContactForm key={revision} initial={result} canVerifyEmail={canVerifyEmail} />}
    {(result || error) && <button className="contact-reload" type="button" onClick={() => setRevision(value => value + 1)}>
      {t('Reload saved contact options')}
    </button>}
  </section>;
}

export function ListingContactOptions({listing, title}) {
  const {t} = useLocale();
  const [copyStatus, setCopyStatus] = useState('');
  const {result} = useResource(path('listing-contact', {id: listing}));
  const email = result?.emailVerified ? result.options.email : null;
  const available = optionalChannels.filter(channel => result?.options[channel.key]);
  if (!email && !available.length) return null;
  const draft = t('Hi, I’m interested in {listing} on Kioski. Is it still available?')
    .replace('{listing}', () => title.replace(/\s+/g, ' '));
  const [local, domain] = email?.split('@') || [];
  return <div className="listing-contact-options">
    {email && <p className="listing-contact-email">
      <a className="profile-link" href={'mailto:' + encodeURIComponent(local) + '@' + domain + '?body=' + encodeURIComponent(draft)}
        rel="noreferrer">{t('Email seller')}</a>
      <small className="muted">{t('Verified email')}</small>
    </p>}
    {available.length > 0 && <details className="contact-disclosure" onToggle={() => setCopyStatus('')}>
      <summary>{t('Other ways to contact')}</summary>
      <ul className="tags">
        {available.map(({key, label, action, link}) => {
          const value = result.options[key];
          return <li key={key}>
            {link ? <a href={link(value, draft)} rel="noreferrer">{t(action)}</a> : <>
              <button type="button" onClick={async () => {
                try {
                  await navigator.clipboard.writeText(value);
                  setCopyStatus('WeChat ID copied.');
                } catch {
                  setCopyStatus('Select the WeChat ID to copy it.');
                }
              }}>{t(action)}</button>
              <code>{value}</code>
            </>}
            <small className="muted">{result.verifiedChannels?.includes(key)
              ? t('{channel} verified').replace('{channel}', () => t(label)) : t('Ownership unverified')}</small>
          </li>;
        })}
      </ul>
      <p className="muted" role="status">{copyStatus && t(copyStatus)}</p>
    </details>}
  </div>;
}
