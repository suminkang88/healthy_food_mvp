import test from 'node:test';
import assert from 'node:assert/strict';
import { storeCatalog } from '../data/catalog.mjs';
import { checkOrder, priceSet, recommendations, replacement } from '../data/order.mjs';

test('set discount is rounded down before a coupon is applied', () => {
  assert.deepEqual(priceSet(5000, 2000, 500), {
    main: 5000, regular: 7000, discount: 700, total: 6300, extra: 1300, coupon: 500, payable: 5800,
  });
  assert.equal(priceSet(121, 12).discount, 13);
  assert.equal(priceSet(100, 20, 500).payable, 0);
});

test('only available stock is ranked by extra price, with stable menu preference on ties', () => {
  const catalog = storeCatalog('gangnam');
  const result = recommendations(catalog, catalog.mains[0]);
  assert.deepEqual(result.available.map(({ side }) => side.id), ['salad', 'carrots']);
  assert.deepEqual(result.unavailable.map(({ side }) => side.stock), ['unknown']);
});

test('an out-of-stock side is replaced with a set at the same extra price', () => {
  const expected = priceSet(5000, 2000);
  const result = checkOrder({ storeId: 'yeonnam', mainId: 'chicken', sideId: 'salad', expected });
  assert.equal(result.replacement.id, 'carrots');
  assert.equal(result.replacement.price.extra, expected.extra);
  const store = storeCatalog('seongsu');
  assert.equal(replacement(recommendations(store, store.mains[0]).available, 1600).side.id, 'fruit');
});

test('checkout detects expired coupons and changes in the quoted amounts', () => {
  const order = { storeId: 'seongsu', mainId: 'chicken', sideId: 'salad' };
  const now = 10000;
  const coupon = { amount: 500, expiresAt: now + 1, redeemed: false };
  const expected = priceSet(5000, 2000, 500);
  assert.equal(checkOrder({ ...order, expected, coupon }, now).price.payable, 5800);
  assert.match(checkOrder({ ...order, expected, coupon }, now + 1).error, /쿠폰/);
  assert.match(checkOrder({ ...order, expected: { ...expected, regular: 1 }, coupon }, now).error, /가격/);
});
