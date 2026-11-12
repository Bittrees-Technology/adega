import {identity as normalizeIdentity} from '../shared/sso/client.mjs';
import {emailAdminRoleId,emailAdminSubject,kioskiProjectId as project} from '../shared/kioski-email-admin.mjs';
import {encodeAbiParameters, encodeFunctionData, getAddress, keccak256, parseAbi, parseAbiParameters, toBytes, zeroAddress} from 'viem';
import {problem} from './http.mjs';

const registry = '0x08BFBbB5eA8e8a2CE10011dF30f4FC880Cd931FC';
const registryAbi = parseAbi([
  'function assignRole(bytes32 project, bytes32 subject, bytes32 role, uint64 expiresAt)',
  'function assignAdmin(bytes32 project, address wallet, uint64 expiresAt)',
  'function appointSuperadmin(bytes32 project, address wallet, uint64 expiresAt)',
]);
const moderatorRoleId = keccak256(toBytes('bittrees.project.kioski.role.catalog_manager.v1'));
const walletSubjectParameters = parseAbiParameters('string,address');
const walletPattern = /^0x[0-9a-f]{40}$/;

export function managementAccess(identity, decision, now = Date.now()) {
  const wallet = walletPattern.test(identity);
  const current = decision?.authoritative === true && decision.enrolled === true && decision.expiresAt > now &&
    decision.administration?.project === 'kioski' && decision.administration.status === 'current';
  const roles = current && wallet && decision.actions.includes('project.admin') ? decision.administration.roles : [];
  const emailAdmin = current && !wallet && decision.actions.includes('role.email-admin') &&
    decision.request?.authenticatedWallet === null && decision.request.verifiedEmails?.some(proof => proof.email === identity);
  const superadmin = roles.includes('superadmin');
  return {
    wallet: wallet ? identity : null,
    admin: roles.includes('admin') || Boolean(emailAdmin),
    superadmin,
    ...(superadmin && decision.actions.includes('role.email-admin-manage') ? {emailAdminReady:true} : {}),
  };
}

export function prepareRoleChange(access, body, now = Date.now(), subjectSecret) {
  const {role, action, wallet} = body;
  if (!access.admin) throw problem(403, 'Kioski administration required.');
  if (!['admin','superadmin','moderator'].includes(role)) throw problem(400, 'Choose a Kioski role.');
  if (!access.superadmin) throw problem(403, 'Kioski Superadmin required.');
  if (action !== 'assign' && action !== 'revoke') throw problem(400, 'Choose a role action.');
  if (action === 'assign' && (!Number.isSafeInteger(body.expiresAt) || body.expiresAt <= Math.floor(now / 1000))) {
    throw problem(400, 'Choose a future expiration.');
  }
  const expiresAt = action === 'revoke' ? 0n : BigInt(body.expiresAt);
  if (body.recipient === 'email') {
    if (role !== 'admin' || !access.emailAdminReady) throw problem(403, 'Email Admin assignments are unavailable.');
    let email;
    try { email = normalizeIdentity(body.email); } catch { throw problem(400, 'Enter a valid email address'); }
    if (!email.includes('@')) throw problem(400, 'Enter a valid email address');
    const data=encodeFunctionData({abi:registryAbi,functionName:'assignRole',
      args:[project,emailAdminSubject(email,subjectSecret),emailAdminRoleId,expiresAt]});
    return {chainId:1,transaction:{from:access.wallet,to:registry,data,value:'0x0'}};
  }
  if (typeof wallet !== 'string' || !walletPattern.test(wallet.toLowerCase()) ||
      wallet.toLowerCase() === zeroAddress || wallet.toLowerCase() === access.wallet) {
    throw problem(400, 'Enter another valid Ethereum wallet address.');
  }
  const target = getAddress(wallet.toLowerCase());
  if (role === 'moderator') {
    const subject = keccak256(encodeAbiParameters(walletSubjectParameters,['bittrees.wallet.v1',target]));
    const data = encodeFunctionData({abi:registryAbi,functionName:'assignRole',
      args:[project,subject,moderatorRoleId,expiresAt]});
    return {chainId:1,transaction:{from:access.wallet,to:registry,data,value:'0x0'}};
  }
  const data = encodeFunctionData({abi:registryAbi,
    functionName:role === 'admin' ? 'assignAdmin' : 'appointSuperadmin',
    args:[project, target, expiresAt]});
  if (role === 'superadmin') return {chainId:1, controllerCall:{to:registry,data,value:'0'}};
  return {chainId:1, transaction:{from:access.wallet,to:registry,data,value:'0x0'}};
}
