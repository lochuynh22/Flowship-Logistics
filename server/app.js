import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { openStore, Conflict } from './store.js';
import { InputError, reconcile } from './match.js';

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
      const report = url.match(/^\/api\/reports\/(\d+)(\/pairs)?$/);
      if (req.method === 'GET') {
        if (url === '/api/config') return send({ demo: Boolean(seed) });
        if (url === '/api/orders') return send(store.orders());
        if (url === '/api/ledger') return send(store.ledger());
        if (url === '/api/reports') return send(store.list());
        if (report && !report[2]) return send(store.get(Number(report[1])));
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
      if (req.method === 'POST') {
        const body = await read(req);
        if (url === '/api/orders') return send(store.add(body), 201);
        const order = url.match(/^\/api\/orders\/(FS\d+)$/);
        if (order) return send(store.change(order[1], body.status));
        if (report?.[2]) return send(store.pair(Number(report[1]), body.left, body.right));
        if (url === '/api/reports') {
          if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 100)
            throw new InputError('Cần tên phiên tối đa 100 ký tự.');
          let ledger = body.ledger;
          if (body.source === 'orders') {
            const entries = store
              .ledger()
              .filter((x) => (!body.from || x.date >= body.from) && (!body.to || x.date <= body.to));
            ledger = [
              'date,reference,amount',
              ...entries.map((x) => [x.date, x.reference, x.amount].join(',')),
            ].join('\n');
          }
          const id = store.save(body.name.trim(), reconcile(ledger, body.bank));
          return send(store.get(id), 201);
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
