import React,{useState} from 'react';
import {ActionForm,api,useResource} from './client.jsx';
import {useLocale} from './locale.jsx';
import {socialProfiles} from '../shared/social-profiles.mjs';

const methods = {whatsapp:'WhatsApp',telegram:'Telegram',wechat:'WeChat ID',sms:'Text message (SMS)',
  ...Object.fromEntries(Object.entries(socialProfiles).map(([key,profile])=>[key,profile.label]))};
const connectLabels = {facebook:'Verify with Facebook',instagram:'Verify with Instagram',twitter:'Verify with X'};
const callbackMessages = {
  cancelled:'Social verification was cancelled.',
  expired:'This verification request expired. Start again.',
  mismatch:'The signed-in profile does not match the saved contact.',
  unavailable:'Automatic verification is unavailable.'
};

export function SellerChannelVerification({options,enabled}) {
  const {t} = useLocale();
  const [revision,setRevision] = useState(0);
  const [telegramUrl,setTelegramUrl] = useState('');
  const [callbackStatus,setCallbackStatus] = useState(()=>new URLSearchParams(location.search).get('contactStatus'));
  const savedChannels = Object.keys(methods).filter(channel=>options[channel]);
  const {result,error} = useResource(enabled && savedChannels.length ? 'seller-verification' : null,revision,true);
  const refresh = () => setRevision(value=>value+1);
  if (!savedChannels.length) return null;
  return <div className="subsection">
    <h3>{t('Verify contact methods')}</h3>
    {error&&<p role="alert">{t(error)}</p>}
    {Object.hasOwn(callbackMessages,callbackStatus)&&<p role="status">
      {t(callbackMessages[callbackStatus])}{' '}
      <button type="button" onClick={()=>{
        const url = new URL(location.href);
        url.searchParams.delete('contactStatus');
        history.replaceState(null,'',url);
        setCallbackStatus(null);
      }}>{t('Done')}</button>
    </p>}
    {result&&savedChannels.map(channel=>{
      const state = result.statuses[channel];
      const auto = result.automatic?.[channel];
      const canStart = result.available[channel];
      return <section className="subsection" key={channel}>
        <h4>{t(methods[channel])}</h4>
        <p>{options[channel]}</p>
        {state==='verified' ? <p>{t('Ownership verified')}</p> : <>
          {auto&&<ActionForm button={connectLabels[channel]} onSubmit={async ()=>{
            const {url} = await api('social-verification/start',{data:{channel}});
            location.assign(url);
          }}/>}
          {!auto&&!canStart&&<p>{t('Ownership unverified')}</p>}
          {canStart&&<>
            {state==='pending'&&telegramUrl&&<p><a href={telegramUrl} target="_blank" rel="noreferrer">
              {t('Open Telegram and press Start')}</a></p>}
            {state==='code'&&<ActionForm button="Verify contact" onSubmit={async ({code})=>{
              await api('seller-verification',{data:{channel,action:'verify',code}});
              refresh();
            }}>
              <label>{t('Verification code')}<input name="code" inputMode="numeric" pattern="[0-9]{8}" maxLength={8}
                autoComplete="one-time-code" required /></label>
            </ActionForm>}
            {(!state||(channel==='telegram'&&!telegramUrl))&&<ActionForm button="Start verification" onSubmit={async ()=>{
              const started = await api('seller-verification',{data:{channel,action:'start'}});
              if (channel==='telegram') setTelegramUrl(started.url);
              refresh();
            }}/>}
          </>}
        </>}
      </section>;
    })}
    <button type="button" onClick={refresh}>{t('Check verification status')}</button>
  </div>;
}
