import {Readable} from 'node:stream';

export function toRequest(req, origin) {
  const url = new URL(req.url, origin);
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value !== undefined) headers.set(key, Array.isArray(value) ? value.join(', ') : value);
  }
  const options = {method: req.method, headers};
  if (!['GET','HEAD'].includes(req.method)) {
    options.duplex = 'half';
    options.body = req.body === undefined ? Readable.toWeb(req) :
      typeof req.body === 'string' || req.body instanceof Uint8Array ? req.body : JSON.stringify(req.body);
  }
  return new Request(url, options);
}

export async function send(response, res) {
  res.statusCode = response.status;
  for (const [key, value] of response.headers) {
    if (key !== 'set-cookie') res.setHeader(key, value);
  }
  if (response.headers.getSetCookie().length) res.setHeader('Set-Cookie', response.headers.getSetCookie());
  res.end(Buffer.from(await response.arrayBuffer()));
}
