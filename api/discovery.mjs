import {readFile} from 'node:fs/promises';
import {neon} from '@neondatabase/serverless';
import {canonicalOrigin, discovery} from '../lib/discovery.mjs';
import {send} from '../lib/node-http.mjs';

let sql;
let template;

function loadTemplate() {
  template ??= readFile(new URL('../dist-server/index.html', import.meta.url), 'utf8').catch(error => {
    template = undefined;
    throw error;
  });
  return template;
}

export default async function handler(req, res) {
  const url = new URL(req.url, canonicalOrigin);
  if (req.headers.host !== new URL(canonicalOrigin).host || url.pathname.startsWith('/api/')) {
    return send(new Response('Page unavailable', {status:404, headers:{'X-Robots-Tag':'noindex'}}),res);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return send(new Response(null, {status:405, headers:{Allow:'GET, HEAD'}}),res);
  }
  // Keep request handling for cart and inbox independent of database configuration.
  const query = (strings, ...values) => {
    sql ??= neon(process.env.KIOSKI_DATABASE_URL);
    return sql(strings, ...values);
  };
  const result = await discovery(query, url, loadTemplate);
  return send(req.method === 'HEAD' ? new Response(null,{status:result.status,headers:result.headers}) : result,res);
}
