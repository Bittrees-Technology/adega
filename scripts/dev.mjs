import {createServer} from 'vite';
import pg from 'pg';
import {createApp} from '../lib/app.mjs';
import {send, toRequest} from '../lib/node-http.mjs';

const origin = 'http://127.0.0.1:5173';
const connectionString = process.env.KIOSKI_LOCAL_DATABASE_URL;
if (!connectionString || !['localhost','127.0.0.1'].includes(new URL(connectionString).hostname)) {
  throw Error('Set KIOSKI_LOCAL_DATABASE_URL to a local Postgres database');
}
const pool = new pg.Pool({connectionString, max: 4});
const sql = async (strings, ...values) => {
  const query = strings.reduce((text, piece, index) => text + (index ? '$' + index : '') + piece, '');
  return (await pool.query(query, values)).rows;
};
const env = {KIOSKI_WALLET_ENABLED: '1'};
const app = createApp({sql, origin, env});
const vite = await createServer({plugins: [{name: 'kioski-api', configureServer(server) {
  server.middlewares.use(async (req, res, next) => {
    if (!req.url.startsWith('/api/')) return next();
    await send(await app(toRequest(req, origin)), res);
  });
}}], server: {host: '127.0.0.1', port: 5173, strictPort: true}});
await vite.listen();
vite.printUrls();
