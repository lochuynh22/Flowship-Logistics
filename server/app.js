import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { openStore, Conflict } from './store.js';
import { route } from './routes.js';
import { InputError } from './match.js';

const mime = {
  js: 'text/javascript',
  html: 'text/html',
  css: 'text/css',
  svg: 'image/svg+xml',
  csv: 'text/csv',
};
async function read(req) {
  if (!req.headers['content-type']?.startsWith('application/json'))
    throw new InputError('Cần gửi JSON.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 6 * 1024 * 1024) throw new InputError('Tổng dữ liệu quá 6 MB.');
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString());
    if (body && typeof body === 'object' && !Array.isArray(body)) return body;
  } catch {}
  throw new InputError('Dữ liệu không hợp lệ.');
}
export function createApp(path, seed) {
  const store = openStore(path);
  if (seed && !store.orders().length) seed(store);
  const server = createServer(async (req, res) => {
    const send = (value, status = 200) => {
      if (!value) {
        status = 404;
        value = { error: 'Không tìm thấy dữ liệu.' };
      }
      res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      });
      res.end(JSON.stringify(value));
    };
    try {
      const url = new URL(req.url, 'http://localhost').pathname;
      if (url.startsWith('/api/')) {
        const body = req.method === 'POST' ? await read(req) : null;
        const { data, status } = route(store, url, req.method, body, { demo: Boolean(seed) });
        return send(data, status);
      }
      if (req.method === 'GET') {
        const file = url === '/' ? 'index.html' : url.slice(1);
        if (['latin.woff2', 'vietnamese.woff2'].includes(file)) {
          const font =
            '../node_modules/@fontsource-variable/inter/files/inter-' +
            file.split('.')[0] +
            '-wght-normal.woff2';
          res.writeHead(200, { 'content-type': 'font/woff2' });
          return res.end(readFileSync(new URL(font, import.meta.url)));
        }
        const asset = new URL(
          file === 'icons.svg' ? '../node_modules/lucide-static/sprite.svg' : '../public/' + file,
          import.meta.url,
        );
        if (/^[a-z0-9-]+\.(html|js|css|svg|csv)$/.test(file) && existsSync(asset)) {
          res.writeHead(200, {
            'content-type': mime[file.split('.').pop()] + '; charset=utf-8',
            'x-content-type-options': 'nosniff',
          });
          return res.end(readFileSync(asset));
        }
      }
      send(null);
    } catch (e) {
      if (e instanceof InputError || e instanceof Conflict)
        return send({ error: e.message }, e instanceof Conflict ? 409 : 400);
      console.error(e);
      send({ error: 'Không thể xử lý yêu cầu.' }, 500);
    }
  });
  server.on('close', () => store.close());
  return server;
}
