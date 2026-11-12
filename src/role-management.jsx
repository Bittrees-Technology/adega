import React, {useState} from 'react';
import {ActionForm, api} from './client.jsx';
import {useLocale} from './locale.jsx';

export function RoleManagement({access}) {
  const {t} = useLocale();
  const [action, setAction] = useState('assign');
  const [role, setRole] = useState('admin');
  const [recipient, setRecipient] = useState('wallet');
  const [hash, setHash] = useState('');
  const [controllerCall, setControllerCall] = useState(null);
  const emailOption=role==='admin'&&access?.emailAdminReady;
  if (!access?.admin) return <p role="alert">{t('Kioski administration required.')}</p>;

  async function submit(data) {
    setHash('');
    setControllerCall(null);
    const expiresAt = action === 'assign' ? Math.floor(Date.parse(data.expiration) / 1000) : undefined;
    const prepared = await api('roles/change', {data: {...data, expiresAt}});
    if (prepared.controllerCall) {
      setControllerCall(prepared.controllerCall);
      return;
    }
    const provider = window.ethereum;
    if (!provider) throw Error('Connect an Ethereum wallet.');
    const [wallet] = await provider.request({method:'eth_requestAccounts'});
    if (wallet?.toLowerCase() !== prepared.transaction.from) throw Error('Select the wallet you signed in with.');
    if (await provider.request({method:'eth_chainId'}) !== '0x1') throw Error('Switch to Ethereum Mainnet.');
    const submitted = await provider.request({method:'eth_sendTransaction', params:[prepared.transaction]});
    if (!/^0x[a-f0-9]{64}$/i.test(submitted || '')) throw Error('The wallet returned no transaction.');
    setHash(submitted);
  }

  return <section className="panel"><h1>{t('Manage roles')}</h1>
    <p>{t('Finalized changes appear automatically in Roles.')}</p>
    {access.superadmin && <ActionForm button={role === 'superadmin' ? 'Prepare TLD approval' : 'Review in wallet'}
      complete={role === 'superadmin' ? 'Ready for TLD review.' : 'Transaction submitted. Waiting for finality.'} onSubmit={submit}>
      <label>{t('Role')}<select name="role" value={role} onChange={event => setRole(event.target.value)}>
        <option value="moderator">{t('Moderator')}</option>
        <option value="admin">{t('Admin')}</option>
        <option value="superadmin">{t('Superadmin')}</option>
      </select></label>
      <label>{t('Role action')}<select name="action" value={action} onChange={event => setAction(event.target.value)}>
        <option value="assign">{t('Assign')}</option>
        <option value="revoke">{t('Revoke')}</option>
      </select></label>
      {emailOption && <label>{t('Assign by')}<select name="recipient" value={recipient} onChange={event => setRecipient(event.target.value)}>
        <option value="wallet">{t('Wallet address')}</option>
        <option value="email">{t('Email address')}</option>
      </select></label>}
      {emailOption && recipient==='email'
        ? <label>{t('Email address')}<input name="email" type="email" required maxLength={254} autoComplete="off" /></label>
        : <label>{t('Wallet address')}<input name="wallet" required pattern="0x[a-fA-F0-9]{40}" autoComplete="off" /></label>}
      {action === 'assign' && <label>{t('Expires')}<input name="expiration" type="datetime-local" required /></label>}
    </ActionForm>}
    {controllerCall && <label>{t('TLD contract call')}<textarea readOnly rows={5}
      value={JSON.stringify(controllerCall, null, 2)} /></label>}
    {hash && <p><a href={'https://etherscan.io/tx/' + hash}>{t('View transaction')}</a></p>}
    <p><a href="https://roles.bittrees.org/role-management?project=kioski">{t('View Kioski in Roles')}</a></p>
    <p><a href="https://tld.bittrees.org">{t('Superadmin approvals in TLD')}</a></p>
  </section>;
}
