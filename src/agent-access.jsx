import React, {useEffect, useId, useRef, useState} from 'react';
import {agentDurations,agentEndpoint,agentScopes,defaultAgentDuration} from '../shared/agent-access.mjs';
import {api,useResource} from './client.jsx';
import {useLocale} from './locale.jsx';

const route = 'settings/agent-access';

function CopyField({label,value,buttonLabel,onCopy}) {
  const {t} = useLocale();
  const id = useId();
  const input = useRef(null);
  return <div className="agent-copy-field">
    <label htmlFor={id}>{t(label)}</label>
    <div>
      <input id={id} ref={input} readOnly value={value} spellCheck={false} autoComplete="off"
        onFocus={event=>event.target.select()}/>
      <button type="button" onClick={async()=>{
        try {
          await navigator.clipboard.writeText(value);
          onCopy('Copied.');
        } catch {
          input.current?.focus();
          input.current?.select();
          onCopy('Use your device’s copy command.');
        }
      }}>{t(buttonLabel)}</button>
    </div>
  </div>;
}

export function AgentAccess({seller}) {
  const {locale,t} = useLocale();
  const [revision,refresh] = useState(0);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState(null);
  const [connection,setConnection] = useState(null);
  const [copied,setCopied] = useState('');
  const setupTitle = useRef(null);
  const nameInput = useRef(null);
  const {result,error} = useResource(route,revision,true);
  const scopes = Object.entries(agentScopes).filter(([scope])=>seller || scope!=='listings.manage');
  useEffect(()=>{
    if (connection) setupTitle.current?.focus();
  },[connection]);

  async function save(data) {
    setBusy(true);
    setNotice(null);
    try {
      const response = await api(route,{data});
      refresh(value=>value+1);
      return response;
    } catch (err) {
      setNotice({area:data.action,text:err.message,error:true});
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function create(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const chosen = data.getAll('scope');
    if (!chosen.length) {
      setNotice({area:'create',text:'Choose the permissions to grant.',error:true});
      event.currentTarget.querySelector('[name="scope"]')?.focus();
      return;
    }
    const response = await save({action:'create',label:data.get('label'),scopes:chosen,duration:data.get('duration')});
    if (response) {
      setCopied('');
      setConnection(response);
    }
  }

  async function revoke(id) {
    if (!window.confirm(t('Revoke this agent connection?'))) return;
    if (await save({action:'revoke',id})) {
      if (connection?.grant.id===id) setConnection(null);
      setNotice({area:'revoke',text:'Connection revoked.'});
    }
  }

  return <section className="panel agent-access">
    <header>
      <h1>{t('Agent access')}</h1>
      <p>{t('Give an AI agent access to your listings or conversations.')}</p>
    </header>
    <div className="agent-access-grid">
      {connection ? <section className="agent-setup" aria-labelledby="agent-setup-heading">
        <h2 id="agent-setup-heading" ref={setupTitle} tabIndex={-1}>{t('Connect your MCP client')}</h2>
        <p>{t('Save this token in your client’s secret settings as its bearer token. Kioski shows it only here.')}</p>
        <CopyField label="MCP server URL" value={agentEndpoint} buttonLabel="Copy URL" onCopy={setCopied}/>
        <CopyField label="Bearer token" value={connection.token} buttonLabel="Copy token" onCopy={setCopied}/>
        <p className="agent-feedback muted" role="status">{t(copied)}</p>
        <button className="primary" type="button" onClick={()=>{
          setConnection(null);
          requestAnimationFrame(()=>nameInput.current?.focus());
        }}>{t('Done')}</button>
      </section> : <section aria-labelledby="new-agent-heading">
        <h2 id="new-agent-heading">{t('New connection')}</h2>
        <form className="agent-grant-form" onSubmit={create}>
          <label>{t('Connection name')}
            <input ref={nameInput} name="label" minLength={2} maxLength={80} required autoComplete="off"/>
          </label>
          <fieldset>
            <legend>{t('Permissions')}</legend>
            {scopes.map(([scope,label])=><label key={scope}>
              <input type="checkbox" name="scope" value={scope}/>{t(label)}
            </label>)}
          </fieldset>
          <label>{t('Connection duration')}
            <select name="duration" defaultValue={defaultAgentDuration}>
              {Object.entries(agentDurations).map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}
            </select>
          </label>
          {notice?.area==='create'&&<p className="agent-feedback" role="alert">{t(notice.text)}</p>}
          <button type="submit" className="primary" disabled={busy}>{t('Create connection')}</button>
        </form>
      </section>}

      <section className="agent-connections" aria-labelledby="agent-connections-heading">
        <h2 id="agent-connections-heading">{t('Active connections')}</h2>
        {error&&<p role="alert">{t(error)}</p>}
        {!error&&!result&&<p role="status" className="muted">{t('Loading connections…')}</p>}
        {notice?.area==='revoke'&&<p className="agent-feedback" role={notice.error?'alert':'status'}>{t(notice.text)}</p>}
        {result?.grants.length===0&&<p className="muted">{t('No active connections.')}</p>}
        {result?.grants.length>0&&<ul className="plain-list">{result.grants.map(grant=><li key={grant.id}>
          <div>
            <strong>{grant.label}</strong>
            <p className="muted">{grant.scopes.map(scope=>t(agentScopes[scope])).join(' · ')}</p>
            <p>{grant.expires_at===null ? t('Until revoked') : <>{t('Expires')} <time dateTime={grant.expires_at}>
              {new Date(grant.expires_at).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short'})}</time></>}</p>
          </div>
          <button type="button" disabled={busy} aria-label={t('Revoke')+' '+grant.label}
            onClick={()=>void revoke(grant.id)}>{t('Revoke')}</button>
        </li>)}</ul>}
      </section>
    </div>
  </section>;
}
