import assert from 'node:assert/strict';
import {test} from 'node:test';
import {formatPriceUnits,normalizePrice,priceUnits} from '../shared/currencies.mjs';

test('prices retain the full precision of each denomination', () => {
  assert.equal(normalizePrice('12','EUR'),'12.00');
  assert.equal(normalizePrice('0.00000001','BTC'),'0.00000001');
  assert.equal(normalizePrice('0.000000001','BTC'),null);
  assert.equal(normalizePrice('2100000000000000','SATS'),'2100000000000000');
  assert.equal(normalizePrice('1.5','SATS'),null);
  assert.equal(normalizePrice('5.1','JPY'),null);
  assert.equal(normalizePrice('2000.5','CLP'),null);
  assert.equal(normalizePrice('2000','CLP'),'2000');
  assert.equal(normalizePrice('38.2','NZD'),'38.20');
  assert.equal(normalizePrice('0.000000000000000001','ETH'),'0.000000000000000001');
  assert.equal(normalizePrice('0.0000000000000000001','ETH'),null);
  assert.equal(normalizePrice('1e-18','ETH'),null);
  assert.equal(normalizePrice('1',['BTC']),null);
});

test('cart-sized sums and localized formatting use integer units', () => {
  const amount = priceUnits('1234567890.000000000000000001','ETH');
  const next = priceUnits('0.000000000000000002','ETH');
  assert.equal(formatPriceUnits(amount+next,'ETH','en'),'1,234,567,890.000000000000000003\u00a0ETH');
  assert.equal(formatPriceUnits(3n,'ETH','fr'),'0,000000000000000003\u00a0ETH');
  assert.equal(formatPriceUnits(100000000n,'SATS','en'),'100,000,000\u00a0sats');
  assert.equal(formatPriceUnits(1200n,'USD','en'),'$12.00');
});
