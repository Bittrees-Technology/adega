import {ecosystemAccess, ecosystemSubject} from './ecosystem-client.mjs';
import {managementAccess} from './role-management.mjs';

export function canModerate(decision, identity, now = Date.now()) {
  return Boolean(decision?.authoritative && decision.enrolled && decision.expiresAt > now &&
    (decision.actions.includes('role.catalog-manager') || managementAccess(identity, decision, now).admin));
}

export async function staffDecision(account, env, fetcher) {
  if (env.KIOSKI_ROLES_ENABLED !== '1') return null;
  const wallet = account.identity.startsWith('0x');
  const subject = ecosystemSubject('kioski', wallet ? 'wallet' : 'email', account.identity, env.ROLES_FEED_SUBJECT_SECRET);
  return ecosystemAccess('kioski', [subject], {
    env, fetcher, authenticatedWallet: wallet ? account.identity : null,
    verifiedEmails: wallet ? [] : [{subject, email: account.identity}]
  });
}
