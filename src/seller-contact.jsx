import React, {useState} from 'react';
import {ActionForm, api, path, useResource} from './client.jsx';
import {useLocale} from './locale.jsx';
import {ContactEmailVerification} from './email-verification.jsx';
import {SellerChannelVerification} from './seller-verification.jsx';
import {socialProfileLink,socialProfiles} from '../shared/social-profiles.mjs';

const channels = [
  {key: 'email', label: 'Email', action: 'Email seller', field: 'Contact email', inputMode: 'email', placeholder: 'seller@example.org',
    link: (value, draft) => {
      const [local, domain] = value.split('@');
      return 'mailto:' + encodeURIComponent(local) + '@' + domain + '?body=' + encodeURIComponent(draft);
    }},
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
  const email = saved.options.email;
  return <><ActionForm button="Save contact options" complete="Contact options saved." onSubmit={async options => {
    setSaved(await api('seller-contact', {data: {version:saved.version, options}}));
  }}>
    {channels.map(channel => <label key={channel.key}>{t(channel.field)}
      <input name={channel.key} defaultValue={initial.options[channel.key] || ''} maxLength={254}
        placeholder={channel.placeholder} inputMode={channel.inputMode} autoCapitalize="none" spellCheck={false} />
    </label>)}
  </ActionForm>
  {email&&<div className="subsection">
    <p><strong>{email}</strong> · {t(saved.emailVerified?'Verified email':'Ownership unverified')}</p>
    {canVerifyEmail&&!saved.emailVerified&&<ContactEmailVerification key={email} purpose="seller" email={email}
      onVerified={verified=>setSaved(current=>current.options.email===verified?{...current,emailVerified:true}:current)} />}
  </div>}
  <SellerChannelVerification key={saved.version} options={saved.options} />
  </>;
}

export function SellerContactSettings({canVerifyEmail}) {
  const {t} = useLocale();
  const [revision, setRevision] = useState(0);
  const {result, error} = useResource('seller-contact', revision);
  return <section className="subsection">
    <h2>{t('Seller contact options')}</h2>
    <p>{t('Signed-in buyers can see the details you save here from your active listings. Clear a field and save to remove it.')}</p>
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
  const [open, setOpen] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const {result} = useResource(path('listing-contact', {id: listing}));
  const available = channels.filter(channel => result?.options[channel.key]);
  if (!available.length) return null;
  const draft = t('Hi, I’m interested in {listing} on Kioski. Is it still available?')
    .replace('{listing}', () => title.replace(/\s+/g, ' '));
  return <div className="listing-contact-options">
    <button type="button" aria-expanded={open} onClick={() => {
      setOpen(!open);
      setCopyStatus('');
    }}>
      {t('Other ways to contact')}
    </button>
    {open && <>
      <ul className="tags">
        {available.map(({key, label, action, link}) => {
          const value = result.options[key];
          const verified = key === 'email' ? result.emailVerified : result.verifiedChannels?.includes(key);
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
            {verified && <small className="muted">{key === 'email' ? t('Verified email') :
              t('{channel} verified').replace('{channel}', () => t(label))}</small>}
          </li>;
        })}
      </ul>
      <p className="muted" role="status">{copyStatus && t(copyStatus)}</p>
    </>}
  </div>;
}
