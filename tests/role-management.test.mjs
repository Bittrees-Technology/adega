import {emailAdminRoleId,emailAdminSubject,kioskiProjectId} from '../shared/kioski-email-admin.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {decodeFunctionData, encodeAbiParameters, getAddress, keccak256, parseAbi, parseAbiParameters, toBytes} from 'viem';
import {canModerate} from '../lib/permissions.mjs';
import {managementAccess, prepareRoleChange} from '../lib/role-management.mjs';

const actor = '0x' + 'a'.repeat(40);
const target = '0x' + 'b'.repeat(40);
const now = Date.parse('2026-11-11T12:00:00Z');
const decision = {authoritative:true,enrolled:true,expiresAt:now+5000,actions:['project.admin'],
  administration:{project:'kioski',model:'ecosystem',status:'current',roles:['superadmin','admin']}};
const abi = parseAbi([
  'function assignRole(bytes32 project, bytes32 subject, bytes32 role, uint64 expiresAt)',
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

test('Admin, Superadmin and the project Catalog Manager can moderate independently', () => {
  for (const role of ['admin','superadmin']) {
    const staff = {...decision,administration:{...decision.administration,roles:[role]}};
    assert.equal(canModerate(staff,actor,now),true);
    assert.equal(canModerate(staff,actor,now+5000),false);
  }
  const moderator = {...decision,administration:undefined,actions:['role.catalog-manager']};
  assert.equal(canModerate(moderator,actor,now),true);
  assert.equal(managementAccess(actor,moderator,now).admin,false);
  assert.equal(managementAccess(actor,moderator,now).superadmin,false);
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
  const moderator = prepareRoleChange(access,{role:'moderator',wallet:target,action:'assign',expiresAt},now);
  assert.equal(moderator.transaction.from,actor);
  assert.deepEqual(decodeFunctionData({abi,data:moderator.transaction.data}),{
    functionName:'assignRole',
    args:[kioskiProjectId,keccak256(encodeAbiParameters(parseAbiParameters('string,address'),
      ['bittrees.wallet.v1',getAddress(target)])),
      keccak256(toBytes('bittrees.project.kioski.role.catalog_manager.v1')),BigInt(expiresAt)],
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

test('a verified email Admin can moderate and cannot grant roles or inherit Superadmin', () => {
  const email='seller@example.org';
  const emailDecision={...decision,actions:['role.email-admin'],request:{
    authenticatedWallet:null,verifiedEmails:[{email}],
  },administration:{...decision.administration,roles:[]}};
  const access=managementAccess(email,emailDecision,now);
  assert.deepEqual(access,{wallet:null,admin:true,superadmin:false});
  assert.equal(canModerate(emailDecision,email,now),true);
  assert.equal(managementAccess('other@example.org',emailDecision,now).admin,false);
  assert.equal(managementAccess(email,{...emailDecision,request:{authenticatedWallet:null,verifiedEmails:[]}},now).admin,false);
  assert.throws(()=>prepareRoleChange(access,{role:'admin',action:'revoke',wallet:target},now),{status:403});
});

test('only a wallet Superadmin can prepare an opaque email assignment after definition activation', () => {
  const email='staff@example.org', secret='t'.repeat(48), expiresAt=Math.floor(now/1000)+3600;
  const body={role:'admin',action:'assign',recipient:'email',email:' Staff@EXAMPLE.ORG ',expiresAt};
  const inactive=managementAccess(actor,decision,now);
  assert.throws(()=>prepareRoleChange(inactive,body,now,secret),{status:403});
  const active=managementAccess(actor,{...decision,actions:['project.admin','role.email-admin-manage']},now);
  const result=prepareRoleChange(active,body,now,secret);
  assert(!JSON.stringify(result).includes(email));
  assert.deepEqual(decodeFunctionData({abi,data:result.transaction.data}),{
    functionName:'assignRole',args:[kioskiProjectId,emailAdminSubject(email,secret),emailAdminRoleId,BigInt(expiresAt)],
  });
  assert.throws(()=>prepareRoleChange(active,{...body,role:'superadmin'},now,secret),{status:403});
  assert.equal(decodeFunctionData({abi,data:prepareRoleChange(active,{...body,action:'revoke'},now,secret).transaction.data}).args[3],0n);
});
