import {encodeFunctionData, getAddress, keccak256, parseAbi, toBytes, zeroAddress} from 'viem';
import {problem} from './http.mjs';

const registry = '0x08BFBbB5eA8e8a2CE10011dF30f4FC880Cd931FC';
const project = keccak256(toBytes('bittrees.project.kioski.v1'));
const registryAbi = parseAbi([
  'function assignAdmin(bytes32 project, address wallet, uint64 expiresAt)',
  'function appointSuperadmin(bytes32 project, address wallet, uint64 expiresAt)',
]);
const walletPattern = /^0x[0-9a-f]{40}$/;

export function managementAccess(identity, decision, now = Date.now()) {
  const wallet = walletPattern.test(identity);
  const active = wallet && decision?.authoritative === true && decision.enrolled === true &&
    decision.expiresAt > now && decision.actions.includes('project.admin') &&
    decision.administration?.project === 'kioski' && decision.administration.status === 'current';
  const roles = active ? decision.administration.roles : [];
  return {
    wallet: wallet ? identity : null,
    admin: roles.includes('admin'),
    superadmin: roles.includes('superadmin'),
  };
}

export function prepareRoleChange(access, body, now = Date.now()) {
  const {role, action, wallet} = body;
  if (!access.admin) throw problem(403, 'Kioski administration required.');
  if (role !== 'admin' && role !== 'superadmin') throw problem(400, 'Choose a Kioski role.');
  if (!access.superadmin) throw problem(403, 'Kioski Superadmin required.');
  if (action !== 'assign' && action !== 'revoke') throw problem(400, 'Choose a role action.');
  if (typeof wallet !== 'string' || !walletPattern.test(wallet.toLowerCase()) ||
      wallet.toLowerCase() === zeroAddress || wallet.toLowerCase() === access.wallet) {
    throw problem(400, 'Enter another valid Ethereum wallet address.');
  }
  const target = getAddress(wallet.toLowerCase());
  if (action === 'assign' && (!Number.isSafeInteger(body.expiresAt) || body.expiresAt <= Math.floor(now / 1000))) {
    throw problem(400, 'Choose a future expiration.');
  }
  const expiresAt = action === 'revoke' ? 0n : BigInt(body.expiresAt);
  const data = encodeFunctionData({abi:registryAbi,
    functionName:role === 'admin' ? 'assignAdmin' : 'appointSuperadmin',
    args:[project, target, expiresAt]});
  if (role === 'superadmin') return {chainId:1, controllerCall:{to:registry,data,value:'0'}};
  return {chainId:1, transaction:{from:access.wallet,to:registry,data,value:'0x0'}};
}
