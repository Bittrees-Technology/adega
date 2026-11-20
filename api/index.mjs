import {neon} from '@neondatabase/serverless';
import {createApp} from '../lib/app.mjs';
import {send, toRequest} from '../lib/node-http.mjs';
import {result} from '../lib/http.mjs';

const origin = 'https://adega.bittrees.org';
let app;

export default async function handler(req, res) {
  if (new URL(req.url, origin).pathname !== '/api/listing-photo') res.setHeader('X-Robots-Tag', 'noindex');
  // A deployment alias is not an authentication origin.
  if (req.headers.host !== new URL(origin).host) return send(result({error: 'Use adega.bittrees.org'}, 403), res);
  try {
    app ??= createApp({sql: neon(process.env.ADEGA_DATABASE_URL), origin});
    return await send(await app(toRequest(req, origin)), res);
  } catch {
    return send(result({error: 'Adega is temporarily unavailable'}, 503), res);
  }
}
