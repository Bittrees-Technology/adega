import {ecosystemAccess, ecosystemSubject} from './ecosystem-client.mjs';
import {managementAccess} from './role-management.mjs';

export function canModerate(decision, identity, now = Date.now()) {
  if (!decision?.authoritative || !decision.enrolled || !(decision.expiresAt > now)) return false;
  const {admin,superadmin} = managementAccess(identity, decision, now);
  return admin || superadmin || decision.actions.includes('role.catalog-manager');
}

export async function staffDecision(account, env, fetcher) {
  if (env.ADEGA_ROLES_ENABLED !== '1') return null;
  const wallet = account.identity.startsWith('0x');
  const subject = ecosystemSubject('adega', wallet ? 'wallet' : 'email', account.identity, env.ROLES_FEED_SUBJECT_SECRET);
  return ecosystemAccess('adega', [subject], {
    env, fetcher, authenticatedWallet: wallet ? account.identity : null,
    verifiedEmails: wallet ? [] : [{subject, email: account.identity}]
  });
}
