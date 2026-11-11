import React,{useState} from 'react';
import {ActionForm,api,Paged,useResource} from './client.jsx';
import {useLocale} from './locale.jsx';
import {ContactEmailVerification} from './email-verification.jsx';

export function ForwardingSettings() {
  const {t} = useLocale();
  const {result,error} = useResource('chat-forward');
  const [saved,setSaved] = useState(null);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const current = saved || result;
  async function save(data) {
    setBusy(true);
    setNotice('');
    try {
      setSaved(await api('chat-forward',{data}));
    } catch (err) {
      setNotice(err.message);
    } finally {setBusy(false);}
  }
  return <details className="subsection">
    <summary>{t('Email forwarding')}</summary>
    {(error||notice)&&<p role="alert">{t(error||notice)}</p>}
    {current&&<>
      <p>{t(current.eligible?'Forward copies of new chat messages to your verified email.':
        current.canVerifyEmail?'Verify an email address to enable forwarding.':'Email forwarding is unavailable.')}</p>
      {current.canVerifyEmail&&!current.email&&<ContactEmailVerification purpose="forwarding" onVerified={email=>{
        setSaved({...current,email,eligible:true,enabled:false});
      }} />}
      {current.email&&<p><strong>{current.email}</strong></p>}
      {(current.eligible||current.enabled)&&<button type="button" disabled={busy} onClick={()=>save({enabled:!current.enabled})}>
        {t(current.enabled?'Turn off email forwarding':'Turn on email forwarding')}
      </button>}
      {current.email&&<button type="button" disabled={busy} onClick={()=>save({removeEmail:true})}>{t('Remove forwarding email')}</button>}
    </>}
  </details>;
}

export function SellerChatControls({thread,result,changed,reportMessage,clearReport}) {
  const {t} = useLocale();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  async function block() {
    if (!result.blocked&&!window.confirm(t('Block this buyer across your listings?'))) return;
    setBusy(true);
    setError('');
    try {
      await api('chat-block',{data:{thread,blocked:!result.blocked}});
      changed();
    } catch(err) {setError(err.message);}
    finally {setBusy(false);}
  }
  return <div className="chat-controls">
    {error&&<p role="alert">{t(error)}</p>}
    <button type="button" disabled={busy} onClick={block}>{t(result.blocked?'Unblock buyer':'Block buyer')}</button>
    {result.reported&&<p role="status">{t('Spam report submitted.')}</p>}
    {reportMessage&&!result.reported&&<ActionForm button="Submit spam report" complete="Spam report submitted."
      onSubmit={async data=>{
        await api('chat-report',{data:{thread,message:reportMessage.id,reason:data.reason}});
        clearReport();
        changed();
      }}>
      <p>{t('Kioski moderators will see the selected message and your reason.')}</p>
      <blockquote>{reportMessage.body}</blockquote>
      <label>{t('Reason')}<textarea name="reason" minLength={2} maxLength={500} required rows={2}/></label>
      <button type="button" onClick={clearReport}>{t('Cancel')}</button>
    </ActionForm>}
  </div>;
}

export function SpamReports() {
  const {t} = useLocale();
  const [revision,setRevision] = useState(0);
  return <section className="subsection">
    <h2>{t('Spam reports')}</h2>
    <Paged route="spam-reports" revision={revision} empty="No open spam reports." render={items=>
      <ul className="messages">{items.map(item=><li key={item.id}>
        <strong>{item.title}</strong>
        <p className="muted">{t('Reported account')} {item.account_reference}</p>
        <p>{item.reason}</p>
        <blockquote>{item.message_excerpt}</blockquote>
        <ActionForm button="Mark reviewed" onSubmit={async ()=>{
          await api('review-report',{data:{id:item.id}});
          setRevision(value=>value+1);
        }}/>
      </li>)}</ul>}/>
  </section>;
}
