import test from 'node:test';
import assert from 'node:assert/strict';
import { settings } from '../data/catalog.mjs';
import { balance, koreanWeek, streak, updateMissions } from '../public/meal-data.mjs';

const now = Date.parse('2026-12-08T12:00:00+09:00');
const meal = (when, groups) => ({ at: Date.parse(when), groups });

test('the week rolls over at Monday midnight in Korea', () => {
  assert.equal(koreanWeek(Date.parse('2026-12-06T14:59:59Z')), '2026-11-30');
  assert.equal(koreanWeek(Date.parse('2026-12-06T15:00:00Z')), '2026-12-07');
});

test('balance counts each food group once', () => {
  assert.equal(balance(['grain', 'protein', 'vegetable', 'protein']), 85);
  assert.equal(balance(['grain', 'protein', 'vegetable', 'fruit']), 100);
});

test('a weekly mission stays stable and issues one coupon once', () => {
  const state = { meals: [], coupons: [] };
  assert.equal(updateMissions(state, settings, now).group, 'vegetable');
  state.meals.push(meal('2026-12-07T09:00:00+09:00', ['vegetable']));
  assert.equal(updateMissions(state, settings, now).percent, 50);
  state.meals.push(meal('2026-12-08T09:00:00+09:00', ['vegetable']));
  assert.equal(updateMissions(state, settings, now).percent, 100);
  assert.equal(state.coupons[0].amount, 500);
  assert.equal(state.coupons[0].expiresAt, now + 7 * 86400000);
  state.coupons[0].redeemed = true;
  updateMissions(state, settings, now + 200);
  assert.equal(state.coupons.length, 1);
});

test('streak counts days with records, with or without a record today', () => {
  const meals = ['2026-12-07T09:00:00+09:00', '2026-12-06T10:00:00+09:00', '2026-12-06T09:00:00+09:00']
    .map((when) => meal(when, ['grain']));
  assert.equal(streak(meals, now), 2);
  assert.equal(streak(meals, now + 86400000), 0);
});
