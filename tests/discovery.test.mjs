import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {canonicalOrigin, discovery} from '../lib/discovery.mjs';

const template = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const listing = '10000000-1000-4000-8000-100000000001';
const render = (path, sql) => discovery(sql, new URL(path, canonicalOrigin), () => template);

test('seller-supplied text stays inert in the public document and structured data', async () => {
  const title = 'Desk </script><svg onload="alert(1)"> & $&';
  const result = await render('/listings/' + listing, async () => [{
    id:listing, title, description:title, market_slug:'tools', market:'Tools',
    category:'Used goods', condition:'used', price:'20.00', currency:'EUR', photos:[]
  }]);
  assert.equal(result.status, 200);
  const markup = await result.text();
  assert.ok(markup.includes('Desk &lt;/script&gt;&lt;svg'));
  assert.ok(markup.includes('&amp; $&amp;'));
  assert.doesNotMatch(markup, /<svg|<\/script><svg/);
  assert.equal(JSON.parse(markup.match(/application\/ld\+json">(.*?)<\/script>/)[1]).name, title);
});

test('large catalogs publish a sitemap index and bounded child documents', async () => {
  const sql = async (query, ...parameters) => {
    if (query[0].includes('count(*)')) return [{markets:'2',listings:'5001'}];
    assert.match(query[0], /l.status='active' AND NOT l.moderated AND m.approved/);
    assert.deepEqual(parameters, [5000,5000]);
    return [{id:listing}];
  };
  const index = await (await render('/sitemap.xml', sql)).text();
  assert.match(index, /<sitemapindex/);
  for (const part of ['markets-1','listings-1','listings-2']) assert.ok(index.includes('/sitemaps/' + part + '.xml'));
  const page = await (await render('/sitemaps/listings-2.xml', sql)).text();
  assert.ok(page.includes(canonicalOrigin + '/listings/' + listing));
});

test('private entry points carry noindex without querying the catalog', async () => {
  const query = () => assert.fail('private route attempted to query the catalog');
  for (const path of ['/?cart=1', '/?thread=' + listing, '/?seller=profile']) {
    const result = await render(path, query);
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('x-robots-tag'), 'noindex');
    assert.doesNotMatch(await result.text(), /rel="canonical"|application\/ld\+json/);
  }
});

test('the public terms page works without a database or sign-in', async () => {
  const result = await render('/terms', () => assert.fail('terms queried the database'));
  assert.equal(result.status, 200);
  const markup = await result.text();
  assert.match(markup, /<h1>Terms of Use<\/h1>/);
  assert.ok(markup.includes('rel="canonical" href="' + canonicalOrigin + '/terms"'));
  assert.match(markup, /id="moderation"/);
});

test('the privacy notice is public, cross-linked and independent of the database', async () => {
  const query = () => assert.fail('legal page queried the database');
  const privacy = await render('/privacy', query);
  assert.equal(privacy.status, 200);
  const markup = await privacy.text();
  assert.match(markup, /<h1>Privacy Notice<\/h1>/);
  assert.ok(markup.includes('rel="canonical" href="' + canonicalOrigin + '/privacy"'));
  assert.match(markup, /href="\/terms">Terms of Use/);
  assert.match(await (await render('/terms', query)).text(), /href="\/privacy">Privacy Notice/);
});
