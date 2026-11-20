import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {parseListingCsv} from '../shared/listing-csv.mjs';

const template = readFileSync(new URL('../public/listing-template.csv', import.meta.url), 'utf8');

test('the template opens as multiple wine listings and quoted item details remain intact', () => {
  const examples = parseListingCsv(template);
  assert.equal(examples[0].category, 'red');
  assert.deepEqual(examples[0].varieties, ['touriga-nacional','touriga-franca']);
  assert.equal(examples[0].blend, 'douro-red');
  assert.equal(examples[1].market, 'nz-marlborough');
  assert.equal(examples[1].currency, 'NZD');
  const [first, second] = parseListingCsv('title,description,price,currency,condition,shipping\r\n' +
    '"Chair, oak","With ""new"" feet\nPickup only",25.00,EUR,label-wear,false\r\n\r\n' +
    'Lamp,Working lamp,30000,SATS,label-wear');
  assert.deepEqual(first, {title:'Chair, oak',description:'With "new" feet\nPickup only',price:'25.00',currency:'EUR',condition:'label-wear',shipping:'false'});
  assert.equal(second.shipping, '');
  const [localized] = parseListingCsv('\ufeff\r\ntitle;description;price;currency;condition\r\n椅子;木製椅子;25,50;EUR;used');
  assert.equal(localized.title, '椅子');
  assert.equal(localized.price, '25,50');
  const [blend] = parseListingCsv('title,description,price,currency,varieties,blend\nWine,Red,25,EUR,Shiraz;Garnacha;Syrah,GSM');
  assert.deepEqual(blend.varieties,['syrah','grenache']);
  assert.equal(blend.blend,'gsm');
});

test('malformed files and an oversized row count are rejected before any review', () => {
  const header = 'title,description,price,currency,condition\n';
  assert.throws(() => parseListingCsv(header), /at least one/);
  assert.throws(() => parseListingCsv('title,description,price,currency,condition,owner_id\na,b,1,EUR,label-wear,x'), /headings/);
  assert.throws(() => parseListingCsv(header + 'Desk,"missing a quote,1,EUR,new'), /quotation/);
  assert.throws(() => parseListingCsv(header + 'Desk,Black, steel,1,EUR,new'), /quotation/);
  assert.throws(() => parseListingCsv(header + 'Desk,Steel table,1,EUR,new\n'.repeat(31)), /30 wines/);
  assert.throws(() => parseListingCsv('title,description,price,currency,varieties\nWine,Red,25,EUR,Unknown grape'), /valid grape varieties/);
  assert.throws(() => parseListingCsv('title,description,price,currency,blend\nWine,Red,25,EUR,any'), /valid blend/);
});
