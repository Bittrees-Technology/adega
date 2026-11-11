import {getAddress, stringToHex} from 'viem';
import {createSiweMessage} from 'viem/siwe';

export async function signInProof(provider, address, challenge) {
  const message = createSiweMessage({address: getAddress(address), domain: challenge.domain,
    uri: challenge.uri, version: '1', chainId: 1, nonce: challenge.nonce, issuedAt: new Date(challenge.issuedAt),
    statement: 'Sign in to Kioski.'});
  const signature = await provider.request({method: 'personal_sign', params: [stringToHex(message), address]});
  return {message, signature};
}
