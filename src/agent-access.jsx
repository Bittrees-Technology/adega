import React, {useState} from 'react';
import {agentEndpoint,agentScopes} from '../shared/agent-access.mjs';
import {api,useResource} from './client.jsx';
import {useLocale} from './locale.jsx';

export function AgentAccess({seller}) {
  const {locale,t} = useLocale();
  const [revision,refresh] = useState(0);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const [secret,setSecret] = useState('');
  const {result,error} = useResource('settings/agent-access',revision);
  async function save(data) {
    setBusy(true);
    setNotice('');
    try {
      const response = await api('settings/agent-access',{data});
      refresh(value=>value+1);
      return response;
    } catch (err) {
      setNotice(err.message);
      return null;
    } finally {
      setBusy(false);
    }
  }
  return <section className="panel agent-access">
    <h1>{t('Agent access')}</h1>
    <p>{t('Choose what an AI agent can do on your Kioski account. Connections expire after seven days and can be revoked at any time.')}</p>
    <form onSubmit={async event=>{
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      const response = await save({action:'create',label:data.get('label'),scopes:data.getAll('scope')});
      if (response) {setSecret(response.token);form.reset();}
    }}>
      <label>{t('Connection name')}<input name="label" minLength={2} maxLength={80} required autoComplete="off"/></label>
      <fieldset>
        <legend>{t('Permissions')}</legend>
        {Object.entries(agentScopes).filter(([scope])=>seller || scope!=='listings.manage').map(([scope,label])=>
          <label key={scope} className="checkbox"><input type="checkbox" name="scope" value={scope}/>{t(label)}</label>)}
      </fieldset>
      <button type="submit" className="primary" disabled={busy}>{t('Create connection')}</button>
    </form>
    {secret&&<section className="subsection">
      <h2>{t('Connect your MCP client')}</h2>
      <p>{t('Save this token in your client’s secret settings as its bearer token. Kioski shows it only here.')}</p>
      <label>{t('MCP server URL')}<input readOnly value={agentEndpoint} onFocus={event=>event.target.select()}/></label>
      <label>{t('Bearer token')}<input readOnly value={secret} spellCheck={false} autoComplete="off" onFocus={event=>event.target.select()}/></label>
      <button type="button" onClick={()=>setSecret('')}>{t('Done')}</button>
    </section>}
    <section className="subsection">
      <h2>{t('Active connections')}</h2>
      {(notice||error)&&<p role="alert">{t(notice||error)}</p>}
      {result?.grants.length===0&&<p>{t('No active connections.')}</p>}
      {result?.grants.length>0&&<ul className="plain-list">{result.grants.map(grant=><li key={grant.id}>
        <div>
          <strong>{grant.label}</strong>
          <p>{grant.scopes.map(scope=>t(agentScopes[scope])).join(' · ')}</p>
          <p>{t('Expires')} <time dateTime={grant.expires_at}>
            {new Date(grant.expires_at).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short'})}</time></p>
        </div>
        <button disabled={busy} type="button" onClick={async()=>{
          if (window.confirm(t('Revoke this agent connection?'))) {
            const response = await save({action:'revoke',id:grant.id});
            if (response) setSecret('');
          }
        }}>{t('Revoke')}</button>
      </li>)}</ul>}
    </section>
  </section>;
}
