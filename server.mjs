import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { types } from './web.mjs';
import { api } from './api.mjs';
import { localDatabase } from './database.mjs';

const port = Number(process.env.PORT || 3000);
const root = new URL('./public/', import.meta.url);

const dataPath = new URL('./.data/', import.meta.url);
await mkdir(dataPath, { recursive: true });
const db = localDatabase(process.env.SQLITE_PATH || new URL('gyeotdeulim.sqlite', dataPath));

const server = createServer(async (incoming, outgoing) => {
  try {
    const url = new URL(incoming.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      const hasBody = !['GET', 'HEAD'].includes(incoming.method);
      const request = new Request(url, {
        method: incoming.method,
        headers: incoming.headers,
        ...(hasBody && { body: Readable.toWeb(incoming), duplex: 'half' }),
      });
      const response = await api(request, db);
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      if (response.body) Readable.fromWeb(response.body).pipe(outgoing);
      else outgoing.end();
      return;
    }

    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const extension = file.slice(file.lastIndexOf('.') + 1);
    if (!/^[\w/-]+\.[a-z]+$/.test(file) || !types[extension] || !['GET', 'HEAD'].includes(incoming.method)) {
      outgoing.writeHead(404).end();
      return;
    }
    const contents = await readFile(new URL(file, root));
    outgoing.writeHead(200, { 'Content-Type': types[extension], 'X-Content-Type-Options': 'nosniff' });
    outgoing.end(incoming.method === 'HEAD' ? undefined : contents);
  } catch (error) {
    if (error.code === 'ENOENT') {
      outgoing.writeHead(404).end();
    } else {
      console.error(error);
      outgoing.writeHead(500).end();
    }
  }
});

server.listen(port, '0.0.0.0', () => console.log(`건강한 편의점 개발 서버가 포트 ${port}에서 실행 중입니다.`));
