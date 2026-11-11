import assert from 'node:assert/strict';
import test from 'node:test';
import {decodeFunctionData, getAddress, keccak256, parseAbi, toBytes} from 'viem';
import {canModerate} from '../lib/permissions.mjs';
import {managementAccess, prepareRoleChange} from '../lib/role-management.mjs';

const actor = '0x' + 'a'.repeat(40);
const target = '0x' + 'b'.repeat(40);
const now = Date.parse('2026-11-11T12:00:00Z');
const decision = {authoritative:true,enrolled:true,expiresAt:now+5000,actions:['project.admin'],
  administration:{project:'kioski',model:'ecosystem',status:'current',roles:['superadmin','admin']}};
const abi = parseAbi([
  'function assignAdmin(bytes32 project,address wallet,uint64 expiresAt)',
  'function appointSuperadmin(bytes32 project,address wallet,uint64 expiresAt)',
]);

test('Kioski management and admin moderation require a current verified wallet', () => {
  assert.equal(managementAccess('seller@example.org',decision,now).admin,false);
  assert.equal(managementAccess(actor,{...decision,enrolled:false},now).superadmin,false);
  assert.equal(managementAccess(actor,decision,now+5000).admin,false);
  assert.equal(canModerate(decision,'seller@example.org',now),false);
  assert.equal(canModerate(decision,actor,now),true);
  const admin = managementAccess(actor,{...decision,administration:{...decision.administration,roles:['admin']}},now);
  assert.equal(admin.admin,true);
  assert.throws(() => prepareRoleChange(admin,{role:'admin',wallet:target,action:'revoke'},now), {status:403});
});

test('a Superadmin can prepare an exact Kioski Admin change and an unsigned root request', () => {
  const access = managementAccess(actor,decision,now);
  const expiresAt = Math.floor(now/1000)+3600;
  const admin = prepareRoleChange(access,{role:'admin',wallet:target,action:'assign',expiresAt},now);
  assert.equal(admin.chainId,1);
  assert.equal(admin.transaction.from,actor);
  assert.deepEqual(decodeFunctionData({abi,data:admin.transaction.data}),{
    functionName:'assignAdmin',
    args:[keccak256(toBytes('bittrees.project.kioski.v1')),getAddress(target),BigInt(expiresAt)],
  });
  const root = prepareRoleChange(access,{role:'superadmin',wallet:target,action:'revoke'},now);
  assert.equal(root.transaction,undefined);
  assert.equal(root.controllerCall.to,admin.transaction.to);
  assert.deepEqual(decodeFunctionData({abi,data:root.controllerCall.data}),{
    functionName:'appointSuperadmin',
    args:[keccak256(toBytes('bittrees.project.kioski.v1')),getAddress(target),0n],
  });
  assert.throws(() => prepareRoleChange(access,{role:'admin',wallet:actor,action:'revoke'},now), {status:400});
  assert.throws(() => prepareRoleChange(access,{role:'admin',wallet:target,action:'assign',expiresAt:1},now), {status:400});
});
