import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from '../api.mjs';
import { localDatabase } from '../database.mjs';
import { priceSet } from '../data/order.mjs';
import { koreanWeek } from '../public/meal-data.mjs';

function setup(t) {
  const db = localDatabase(':memory:');
  t.after(() => db.close());
  async function send(path, { key, method = 'GET', body } = {}) {
    const headers = key ? { 'X-Device-Key': key.repeat(64) } : undefined;
    const request = new Request(`http://localhost${path}`, {
      method, headers, body: body && JSON.stringify(body),
    });
    return api(request, db);
  }
  async function register(key, nickname, count) {
    const response = await send('/api/community/profile', {
      key, method: 'PUT', body: { nickname, week: koreanWeek(Date.now()), count, target: 2 },
    });
    assert.equal(response.status, 200);
  }
  return { send, register };
}

test('public feed shares the score and excludes a photo until explicitly posted', async (t) => {
  const { send, register } = setup(t);
  await register('a', '첫 사용자', 2);
  await register('b', '다른 사용자', 1);
  const post = await send('/api/community/posts', {
    method: 'POST', key: 'a', body: { menu: '도시락과 샐러드', groups: ['grain', 'protein', 'vegetable'] },
  });
  assert.equal(post.status, 201);
  const { id } = await post.json();
  const { posts, personal } = await (await send('/api/community', { key: 'b' })).json();
  assert.equal(posts[0].id, id);
  assert.equal(posts[0].score, 85);
  assert.equal(posts[0].photo, null);
  assert.equal(posts[0].mine, false);
  assert.equal(personal.rank, 2);
  assert.equal((await send(`/api/community/posts/${id}`, { method: 'DELETE', key: 'b' })).status, 404);
  assert.equal((await send(`/api/community/posts/${id}`, { method: 'DELETE', key: 'a' })).status, 200);
  assert.deepEqual((await (await send('/api/community')).json()).posts, []);
});

test('a tied rank shares position, and removing the profile removes its publications', async (t) => {
  const { send, register } = setup(t);
  await register('a', '첫 사용자', 2);
  await register('b', '다른 사용자', 2);
  await register('c', '세 번째', 0);
  const feed = await (await send('/api/community')).json();
  assert.deepEqual(feed.leaderboard.map(({ rank }) => rank), [1, 1, 3]);
  const photo = `data:image/jpeg;base64,${Buffer.from([255, 216, 255, 224, 0, 255, 217]).toString('base64')}`;
  const { id } = await (await send('/api/community/posts', {
    method: 'POST', key: 'a', body: { menu: '샐러드', groups: ['vegetable'], photo },
  })).json();
  const publicPhoto = await send(`/api/community/photos/${id}`);
  assert.equal(publicPhoto.headers.get('Content-Type'), 'image/jpeg');
  assert.ok((await publicPhoto.arrayBuffer()).byteLength > 0);
  await send('/api/community/profile', { key: 'a', method: 'DELETE' });
  assert.equal((await send(`/api/community/photos/${id}`)).status, 404);
  const after = await (await send('/api/community', { key: 'a' })).json();
  assert.equal(after.personal, null);
  assert.equal(after.leaderboard.length, 2);
});

test('a coupon can be redeemed only once across simultaneous requests', async (t) => {
  const { send } = setup(t);
  const body = {
    storeId: 'seongsu', mainId: 'chicken', sideId: 'salad', expected: priceSet(5000, 2000, 500),
    coupon: { id: crypto.randomUUID(), amount: 500, expiresAt: Date.now() + 60000, redeemed: false },
  };
  const results = await Promise.all([send('/api/orders', { method: 'POST', body }), send('/api/orders', { method: 'POST', body })]);
  assert.deepEqual(results.map(({ status }) => status).sort(), [201, 409]);
});
