import React,{useState} from 'react';
import {ActionForm,api,useResource} from './client.jsx';
import {useLocale} from './locale.jsx';

const methods = {whatsapp:'WhatsApp',telegram:'Telegram',wechat:'WeChat ID',sms:'Text message (SMS)'};

export function SellerChannelVerification({options}) {
  const {t} = useLocale();
  const [revision,setRevision] = useState(0);
  const [telegramUrl,setTelegramUrl] = useState('');
  const {result,error} = useResource('seller-verification',revision,true);
  const savedChannels = Object.keys(methods).filter(channel=>options[channel]);
  const refresh = () => setRevision(value=>value+1);
  if (!savedChannels.length) return null;
  return <div className="subsection">
    <h3>{t('Verify contact methods')}</h3>
    {error&&<p role="alert">{t(error)}</p>}
    {result&&savedChannels.map(channel=>{
      const state = result.statuses[channel];
      return <section className="subsection" key={channel}>
        <h4>{t(methods[channel])} · {options[channel]}</h4>
        {state==='verified' ? <p>{t('Ownership verified')}</p> :
          !result.available[channel] ? <p>{t('Contact verification is unavailable.')}</p> : <>
          {state==='waiting'&&<p>{t('A Kioski admin will send a code to this WeChat ID.')}</p>}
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
      </section>;
    })}
    <button type="button" onClick={refresh}>{t('Check verification status')}</button>
  </div>;
}

export function WechatVerificationQueue() {
  const {t} = useLocale();
  const [revision,setRevision] = useState(0);
  const [delivery,setDelivery] = useState(null);
  const {result,error} = useResource('seller-verification/wechat-queue',revision);
  return <section className="subsection">
    <h2>{t('WeChat verification requests')}</h2>
    {error&&<p role="alert">{t(error)}</p>}
    {delivery&&<div role="status">
      <p>{t('Send this code through WeChat to the exact ID below. It expires in 30 minutes.')}</p>
      <p><strong>{delivery.target}</strong> · <code>{delivery.code}</code></p>
      <button type="button" onClick={()=>setDelivery(null)}>{t('Done')}</button>
    </div>}
    {!delivery&&result&&result.requests.length===0&&<p>{t('No pending requests.')}</p>}
    {!delivery&&result?.requests.map(request=><ActionForm key={request.id} button="Get WeChat code" onSubmit={async ()=>{
      setDelivery(await api('seller-verification/wechat-queue',{data:{id:request.id}}));
      setRevision(value=>value+1);
    }}>
      <p><strong>{request.target}</strong></p>
    </ActionForm>)}
    <button type="button" onClick={()=>setRevision(value=>value+1)}>{t('Reload')}</button>
  </section>;
}
