import { settings, stores, storeCatalog } from './data/catalog.mjs';
import { checkOrder, recommendations } from './data/order.mjs';

export async function readJson(request, maxBytes = 16000) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Request body is required');
  const decoder = new TextDecoder();
  let body = '';
  let total = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error('Request body is too large');
    }
    body += decoder.decode(value, { stream: true });
  }
  return JSON.parse(body + decoder.decode());
}

export function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}

export async function api(request) {
  const { pathname } = new URL(request.url);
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
    return json({ ...order, id: crypto.randomUUID(), orderedAt: Date.now() }, 201);
  }
  return json({ error: '이 경로를 찾을 수 없어요.' }, 404);
}
