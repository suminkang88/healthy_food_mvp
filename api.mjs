import { settings, stores, storeCatalog } from './data/catalog.mjs';
import { checkOrder, recommendations } from './data/order.mjs';

import { json, readJson } from './http.mjs';
import { communityApi, uuid } from './community-api.mjs';

export async function api(request, db) {
  const { pathname } = new URL(request.url);
  if (pathname === '/api/community' || pathname.startsWith('/api/community/')) {
    return communityApi(request, db, pathname);
  }
  if (request.method === 'GET' && pathname === '/api/catalog') {
    return json({ stores, settings });
  }
  if (request.method === 'GET' && pathname.startsWith('/api/catalog/')) {
    const catalog = storeCatalog(pathname.slice('/api/catalog/'.length));
    if (!catalog) return json({ error: '매장을 찾을 수 없어요.' }, 404);
    return json({
      ...catalog,
      recommendations: Object.fromEntries(catalog.mains.map((main) => [main.id, recommendations(catalog, main)])),
    });
  }
  if (request.method === 'POST' && pathname === '/api/orders') {
    let input;
    try {
      input = await readJson(request);
    } catch {
      return json({ error: '주문 내용을 읽을 수 없어요.' }, 400);
    }
    if (!Number.isFinite(input?.expected?.extra)) return json({ error: '주문 금액을 확인해 주세요.' }, 400);
    const order = checkOrder(input);
    if (order.error) return json(order, 409);
    if (input.coupon) {
      if (typeof input.coupon.id !== 'string' || !uuid.test(input.coupon.id)) {
        return json({ error: '쿠폰 번호를 확인해 주세요.' }, 400);
      }
      const result = await db.prepare('INSERT INTO used_coupons (id, expires_at) VALUES (?, ?) ON CONFLICT DO NOTHING')
        .bind(input.coupon.id, input.coupon.expiresAt).run();
      if (!result.meta.changes) return json({ error: '이미 사용한 쿠폰이에요.' }, 409);
    }
    return json({ ...order, id: crypto.randomUUID(), orderedAt: Date.now() }, 201);
  }
  return json({ error: '이 경로를 찾을 수 없어요.' }, 404);
}
