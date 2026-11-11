import {encodeAbiParameters,keccak256,parseAbiParameters,toBytes} from 'viem';
import {ecosystemSubject} from './ecosystem-authority.mjs';

export const kioskiProjectId=keccak256(toBytes('bittrees.project.kioski.v1'));
export const emailAdminRoleId=keccak256(toBytes('bittrees.project.kioski.role.email_admin.v1'));
export const emailAdminCapabilities=keccak256(toBytes(JSON.stringify(['role.email-admin'])));

export function emailAdminSubject(email, secret) {
  const opaque=ecosystemSubject('kioski','email',email,secret);
  return keccak256(encodeAbiParameters(parseAbiParameters('string,bytes32,string'),
    ['bittrees.subject.v1',kioskiProjectId,opaque]));
}
