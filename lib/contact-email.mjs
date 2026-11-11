import {equal} from '../shared/sso/client.mjs';
import {hash} from './security.mjs';
import {problem,result} from './http.mjs';
import {contactEmail} from './seller-contact.mjs';

export async function verifyContactEmail(sql, auth, account, request, body, confirm) {
  const {purpose} = body;
  if (purpose !== 'forwarding' && purpose !== 'seller') throw problem(400, 'Choose an email verification purpose.');
  if (purpose === 'seller' && !account.seller_name) throw problem(403, 'Create a seller profile first');
  if (purpose === 'forwarding' && account.identity.includes('@')) {
    throw problem(400, 'Your sign-in email is already verified.');
  }
  if (!auth.emailEnabled) throw problem(503, 'Email verification is unavailable.');
  const sessionHash = hash(account.key);
  if (!confirm) {
    const email = contactEmail(body);
    if (!email) throw problem(400, 'Enter a valid contact email.');
    if (purpose === 'seller') {
      const [settings] = await sql`SELECT contact_options->>'email' AS email FROM kioski.accounts WHERE id=${account.id}`;
      if (settings?.email !== email) throw problem(409, 'Save your contact email first.');
    }
    const challenge = await auth.sendEmailCode(request,email,body.locale,(challengeHash,proofHash) =>
      sql`INSERT INTO kioski.contact_email_challenges
        (account_id,purpose,session_hash,challenge_hash,email,proof_hash,expires_at)
        VALUES (${account.id},${purpose},${sessionHash},${challengeHash},${email},${proofHash},now()+interval '10 minutes')
        ON CONFLICT (account_id,purpose) DO UPDATE SET session_hash=EXCLUDED.session_hash,
          challenge_hash=EXCLUDED.challenge_hash,email=EXCLUDED.email,proof_hash=EXCLUDED.proof_hash,
          expires_at=EXCLUDED.expires_at,attempts=0`, 'contact');
    return result({challenge});
  }

  const invalid = () => problem(401, 'Invalid or expired code');
  const {challenge, code} = body;
  if (typeof challenge !== 'string' || !/^[a-f0-9]{64}$/.test(challenge) ||
      typeof code !== 'string' || !/^[0-9]{8}$/.test(code)) throw invalid();
  const challengeHash = hash(challenge);
  const proofHash = hash(challenge + ':' + code);
  const [attempt] = await sql`UPDATE kioski.contact_email_challenges SET attempts=attempts+1
    WHERE account_id=${account.id} AND purpose=${purpose} AND session_hash=${sessionHash}
      AND challenge_hash=${challengeHash} AND attempts<5 AND expires_at>now() RETURNING proof_hash`;
  if (!attempt || !equal(attempt.proof_hash,proofHash)) throw invalid();
  const [saved] = await sql`WITH proof AS (
    DELETE FROM kioski.contact_email_challenges WHERE account_id=${account.id} AND purpose=${purpose}
      AND session_hash=${sessionHash} AND challenge_hash=${challengeHash} AND proof_hash=${proofHash}
      AND expires_at>now() AND EXISTS (
        SELECT FROM kioski.sessions WHERE hash=${sessionHash} AND account_id=${account.id} AND expires_at>now()
      ) RETURNING email
  ) UPDATE kioski.accounts a SET
    forward_email=CASE WHEN ${purpose}='forwarding' THEN proof.email ELSE a.forward_email END,
    chat_forward=CASE WHEN ${purpose}='forwarding' AND a.forward_email IS DISTINCT FROM proof.email
      THEN false ELSE a.chat_forward END,
    verified_contact_email=CASE WHEN ${purpose}='seller' THEN proof.email ELSE a.verified_contact_email END
    FROM proof WHERE a.id=${account.id} AND (${purpose}='forwarding' OR a.contact_options->>'email'=proof.email)
    RETURNING proof.email`;
  if (!saved) throw invalid();
  return result({email:saved.email});
}
