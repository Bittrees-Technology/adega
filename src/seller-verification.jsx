import React,{useState} from 'react';
import {ActionForm,api,useResource} from './client.jsx';
import {useLocale} from './locale.jsx';
import {socialProfileLink,socialProfiles} from '../shared/social-profiles.mjs';

const methods = {whatsapp:'WhatsApp',telegram:'Telegram',wechat:'WeChat ID',sms:'Text message (SMS)',
  ...Object.fromEntries(Object.entries(socialProfiles).map(([key,profile])=>[key,profile.label]))};
const connectLabels = {facebook:'Verify with Facebook',instagram:'Verify with Instagram',twitter:'Verify with X'};
const callbackMessages = {
  cancelled:'Social verification was cancelled.',
  expired:'This verification request expired. Start again.',
  mismatch:'The signed-in profile does not match the saved contact.',
  unavailable:'Automatic verification is unavailable.'
};

export function SellerChannelVerification({options}) {
  const {t} = useLocale();
  const [revision,setRevision] = useState(0);
  const [telegramUrl,setTelegramUrl] = useState('');
  const [manual,setManual] = useState({});
  const [callbackStatus,setCallbackStatus] = useState(()=>new URLSearchParams(location.search).get('contactStatus'));
  const {result,error} = useResource('seller-verification',revision,true);
  const savedChannels = Object.keys(methods).filter(channel=>options[channel]);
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
      const showManual = result.available[channel] && (!auto || manual[channel] || state==='waiting' || state==='code');
      return <section className="subsection" key={channel}>
        <h4>{t(methods[channel])}</h4>
        <p>{options[channel]}</p>
        {state==='verified' ? <p>{t('Ownership verified')}</p> : <>
          {auto&&<ActionForm button={connectLabels[channel]} onSubmit={async ()=>{
            const {url} = await api('social-verification/start',{data:{channel}});
            location.assign(url);
          }}/>}
          {auto&&result.available[channel]&&!showManual&&<button type="button" onClick={()=>
            setManual(previous=>({...previous,[channel]:true}))}>{t('Use a verification code instead')}</button>}
          {!auto&&!showManual&&<p>{t('Contact verification is unavailable.')}</p>}
          {showManual&&<>
            {state==='waiting'&&<p>{t('A Kioski admin will send a code to this contact on its platform.')}</p>}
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

export function ManualVerificationQueue() {
  const {t} = useLocale();
  const [revision,setRevision] = useState(0);
  const [delivery,setDelivery] = useState(null);
  const route = 'seller-verification/manual-queue';
  const {result,error} = useResource(route,revision);
  return <section className="subsection">
    <h2>{t('Contact verification requests')}</h2>
    {error&&<p role="alert">{t(error)}</p>}
    {delivery&&<div role="status">
      <p>{t('Send this code through the named platform to the exact contact below. It expires in 30 minutes.')}</p>
      <VerificationTarget request={delivery} />
      <p><code>{delivery.code}</code></p>
      <button type="button" onClick={()=>setDelivery(null)}>{t('Done')}</button>
    </div>}
    {!delivery&&result&&result.requests.length===0&&<p>{t('No pending requests.')}</p>}
    {!delivery&&result?.requests.map(request=><ActionForm key={request.id} button="Get verification code" onSubmit={async ()=>{
      setDelivery(await api(route,{data:{id:request.id}}));
      setRevision(value=>value+1);
    }}>
      <VerificationTarget request={request} />
    </ActionForm>)}
    <button type="button" onClick={()=>setRevision(value=>value+1)}>{t('Reload')}</button>
  </section>;
}

function VerificationTarget({request}) {
  const {t} = useLocale();
  const url = socialProfileLink(request.channel,request.target);
  return <p><strong>{t(methods[request.channel])}</strong> · {url
    ? <a href={url} target="_blank" rel="noreferrer">{url}</a> : request.target}</p>;
}
