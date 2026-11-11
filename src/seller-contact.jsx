import React, {useState} from 'react';
import {ActionForm, api, path, useResource} from './client.jsx';
import {useLocale} from './locale.jsx';
import {ContactEmailVerification} from './email-verification.jsx';
import {SellerChannelVerification} from './seller-verification.jsx';
import {socialProfileLink,socialProfiles} from '../shared/social-profiles.mjs';

const channels = [
  {key: 'email', label: 'Email', field: 'Contact email', inputMode: 'email', placeholder: 'seller@example.org',
    link: value => {
      const [local, domain] = value.split('@');
      return 'mailto:' + encodeURIComponent(local) + '@' + domain;
    }},
  {key: 'whatsapp', label: 'WhatsApp', field: 'WhatsApp number or link', placeholder: '+12025550123',
    link: value => 'https://wa.me/' + value.slice(1)},
  {key: 'telegram', label: 'Telegram', field: 'Telegram username or link', placeholder: '@username',
    link: value => 'https://t.me/' + value},
  {key: 'wechat', label: 'WeChat ID', field: 'WeChat ID'},
  {key: 'sms', label: 'Text message (SMS)', field: 'SMS number', inputMode: 'tel', placeholder: '+12025550123',
    link: value => 'sms:' + value},
  ...Object.entries(socialProfiles).map(([key,{label,field,placeholder}])=>({
    key,label,field,placeholder,link:value=>socialProfileLink(key,value)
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

export function ListingContactOptions({listing}) {
  const {t} = useLocale();
  const [open, setOpen] = useState(false);
  return <div className="listing-contact-options">
    <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)}>
      {t(open ? 'Hide other contact options' : 'Show other contact options')}
    </button>
    {open && <ContactLinks listing={listing} />}
  </div>;
}

function ContactLinks({listing}) {
  const {t} = useLocale();
  const {result, error} = useResource(path('listing-contact', {id: listing}));
  if (error) return <p role="alert" className="error">{t(error)}</p>;
  if (!result) return <p role="status">{t('Loading…')}</p>;
  const available = channels.filter(channel => result.options[channel.key]);
  if (!available.length) return <p className="muted">{t('This seller uses Kioski Chat.')}</p>;
  return <ul className="tags">
    {available.map(({key, label, link}) => {
      const value = result.options[key];
      return <li key={key}>{link
        ? <a href={link(value)} rel="noreferrer">{t(label)}</a>
        : <span>{t(label)} <strong>{value}</strong></span>}{' '}
        <small className="muted">{t(key==='email'&&result.emailVerified?'Verified email':
          result.verifiedChannels?.includes(key)?'Ownership verified':'Ownership unverified')}</small>
      </li>;
    })}
  </ul>;
}
