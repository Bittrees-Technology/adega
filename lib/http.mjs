import {json} from '../shared/sso/client.mjs';

export function problem(status, message) {
  return Object.assign(new Error(message), {status});
}

export async function input(request) {
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) {
    throw problem(415, 'Send JSON');
  }
  if (Number(request.headers.get('content-length')) > 16384) throw problem(413, 'Request too large');
  const reader = request.body?.getReader();
  if (!reader) throw problem(400, 'Send a JSON object');
  const chunks = [];
  let size = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 16384) {
      await reader.cancel();
      throw problem(413, 'Request too large');
    }
    chunks.push(value);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch {
    // Return a generic parse error to the caller.
  }
  throw problem(400, 'Send a JSON object');
}

export function result(value, status = 200, cookies = []) {
  const response = json(value, status);
  for (const cookie of cookies) response.headers.append('Set-Cookie', cookie);
  return response;
}
