import { settings } from './data/catalog.mjs';
import { balance, groupIds, koreanWeek } from './public/meal-data.mjs';
import { json, readJson } from './http.mjs';

export const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const ownerToken = /^[0-9a-f]{64}$/;
const jpegDataUrl = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/;

async function deviceOwner(request) {
  const token = request.headers.get('X-Device-Key') || '';
  if (!ownerToken.test(token)) return null;
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(hash)].map((value) => value.toString(16).padStart(2, '0')).join('');
}

function jpegBytes(photo) {
  const encoded = typeof photo === 'string' ? photo.match(jpegDataUrl)?.[1] : undefined;
  if (!encoded || encoded.length > 480000 || encoded.length % 4 !== 0) return null;
  const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
  if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255 ||
      bytes.at(-2) !== 255 || bytes.at(-1) !== 217) return null;
  return bytes;
}

async function readInput(request, maxBytes = 4000) {
  try {
    return await readJson(request, maxBytes);
  } catch {
    return null;
  }
}

export async function communityApi(request, db, pathname) {
  const owner = await deviceOwner(request);
  const now = Date.now();
  const week = koreanWeek(now);
  const method = request.method;
  if (method === 'GET' && pathname === '/api/community') {
    const { results: posts } = await db.prepare(`
      SELECT posts.id, owner, menu, groups_json, estimated, created_at, nickname, photo IS NOT NULL AS has_photo
      FROM posts JOIN profiles USING (owner)
      ORDER BY created_at DESC, posts.id LIMIT 40
    `).bind().all();
    const { results } = await db.prepare(`
      WITH scores AS (SELECT owner, nickname, CASE WHEN week = ? THEN progress ELSE 0 END AS progress FROM profiles),
        ranked AS (SELECT *, RANK() OVER (ORDER BY progress DESC) AS rank FROM scores),
        top_scores AS (SELECT * FROM ranked WHERE rank <= 20 ORDER BY rank, nickname, owner LIMIT 50)
      SELECT * FROM top_scores UNION SELECT * FROM ranked WHERE owner = ? ORDER BY rank, nickname, owner
    `).bind(week, owner).all();
    const toRank = (row) => ({
      nickname: row.nickname, progress: row.progress, rank: row.rank, mine: row.owner === owner,
    });
    const myRank = results.find((row) => row.owner === owner);
    return json({
      week,
      leaderboard: results.filter(({ rank }) => rank <= 20).slice(0, 50).map(toRank),
      personal: myRank ? toRank(myRank) : null,
      posts: posts.map((row) => {
        const groups = JSON.parse(row.groups_json);
        return {
          id: row.id, nickname: row.nickname, menu: row.menu, groups, score: balance(groups),
          estimated: Boolean(row.estimated), at: row.created_at, mine: row.owner === owner,
          photo: row.has_photo ? `/api/community/photos/${row.id}` : null,
        };
      }),
    });
  }

  const photoId = pathname.slice('/api/community/photos/'.length);
  if (method === 'GET' && pathname.startsWith('/api/community/photos/') && uuid.test(photoId)) {
    const row = await db.prepare('SELECT photo FROM posts WHERE id = ?').bind(photoId).first();
    const bytes = jpegBytes(row?.photo);
    if (!bytes) return json({ error: '공개 사진을 찾을 수 없어요.' }, 404);
    return new Response(bytes, { headers: {
      'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    } });
  }

  if (!owner) return json({ error: '이 브라우저에서 닉네임을 설정해 주세요.' }, 401);
  if (pathname === '/api/community/profile' && method === 'PUT') {
    const input = await readInput(request);
    const nickname = typeof input?.nickname === 'string' ? input.nickname.trim() : '';
    const count = input?.count;
    const target = input?.target;
    if (!nickname || nickname.length > 18 || /[\u0000-\u001f\u007f]/u.test(nickname) ||
        input.week !== week || target !== settings.missionTarget || !Number.isInteger(count) || count < 0 || count > target) {
      return json({ error: '닉네임과 이번 주 미션 정보를 확인해 주세요.' }, 400);
    }
    await db.prepare(`
      INSERT INTO profiles (owner, nickname, week, progress) VALUES (?, ?, ?, ?)
      ON CONFLICT (owner) DO UPDATE SET nickname = excluded.nickname, week = excluded.week, progress = excluded.progress
    `).bind(owner, nickname, week, Math.round(count / target * 100)).run();
    return json({ nickname });
  }
  if (pathname === '/api/community/profile' && method === 'DELETE') {
    await db.prepare('DELETE FROM profiles WHERE owner = ?').bind(owner).run();
    return json({ deleted: true });
  }
  if (pathname === '/api/community/posts' && method === 'POST') {
    const profile = await db.prepare('SELECT 1 FROM profiles WHERE owner = ?').bind(owner).first();
    if (!profile) return json({ error: '광장에 공유하려면 닉네임을 설정해 주세요.' }, 401);
    const input = await readInput(request, 500000);
    const menu = typeof input?.menu === 'string' ? input.menu.trim() : '';
    const groups = input?.groups;
    if (!menu || menu.length > 160 || !Array.isArray(groups) || groups.length > groupIds.length ||
        !groups.every((id) => groupIds.includes(id)) || (input.photo && !jpegBytes(input.photo))) {
      return json({ error: '공유할 메뉴와 사진을 확인해 주세요.' }, 400);
    }
    const id = crypto.randomUUID();
    await db.prepare(`
      INSERT INTO posts (id, owner, menu, groups_json, estimated, photo, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).bind(id, owner, menu, JSON.stringify([...new Set(groups)]), input.estimated ? 1 : 0, input.photo || null, now).run();
    return json({ id }, 201);
  }

  const postId = pathname.slice('/api/community/posts/'.length);
  if (method === 'DELETE' && pathname.startsWith('/api/community/posts/') && uuid.test(postId)) {
    const result = await db.prepare('DELETE FROM posts WHERE id = ? AND owner = ?').bind(postId, owner).run();
    if (!result.meta.changes) return json({ error: '삭제할 수 있는 게시물을 찾을 수 없어요.' }, 404);
    return json({ deleted: true });
  }
  return json({ error: '이 경로를 찾을 수 없어요.' }, 404);
}
