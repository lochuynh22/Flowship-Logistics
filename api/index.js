import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { BlobPreconditionFailedError, get, put } from '@vercel/blob';
import { seed } from '../server/demo.js';
import { openStore, Conflict } from '../server/store.js';
import { InputError } from '../server/match.js';
import { route } from '../server/routes.js';

const config = { demo: true, online: true };
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const url = new URL(req.url, 'https://localhost').pathname;
  const session = req.headers.cookie?.match(/(?:^|;\s*)__Host-flowship=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (url === '/api/config' && req.method === 'GET') {
    if (!session)
      res.setHeader(
        'Set-Cookie',
        '__Host-flowship=' +
          randomBytes(32).toString('hex') +
          '; HttpOnly; Secure; Path=/; SameSite=Lax; Max-Age=2592000',
      );
    return res.json(config);
  }
  if (!session) return res.status(401).json({ error: 'Hãy bật cookie và tải lại trang.' });
  const write = req.method === 'POST';
  if (write && !req.headers['content-type']?.startsWith('application/json'))
    return res.status(400).json({ error: 'Cần gửi JSON.' });
  const dir = mkdtempSync(join(tmpdir(), 'flowship-'));
  const local = join(dir, 'session.db');
  const key = 'sessions/' + session + '.db';
  let store;
  try {
    const body = write ? req.body : null;
    if (write && (!body || typeof body !== 'object' || Array.isArray(body)))
      throw new InputError('Dữ liệu không hợp lệ.');
    const snapshot = await get(key, { access: 'private', useCache: false });
    if (snapshot) writeFileSync(local, Buffer.from(await new Response(snapshot.stream).arrayBuffer()));
    store = openStore(local);
    if (!snapshot) seed(store);
    const { data, status } = route(store, url, req.method, body, config);
    store.close();
    store = null;
    if (Buffer.byteLength(JSON.stringify(data)) > 4000000)
      throw new InputError('Kết quả quá lớn. Hãy chia nhỏ kỳ đối soát.');
    if (write && status < 300) {
      const bytes = readFileSync(local);
      if (bytes.length > 8000000) throw new InputError('Phiên demo đã đạt giới hạn 8 MB.');
      await put(key, bytes, {
        access: 'private',
        allowOverwrite: !!snapshot,
        ifMatch: snapshot?.blob.etag.replace(/^W\//, ''),
        ttlDays: 30,
      });
    }
    return res.status(status).json(data);
  } catch (err) {
    if (err instanceof InputError) return res.status(400).json({ error: err.message });
    if (err instanceof Conflict) return res.status(409).json({ error: err.message });
    if (err instanceof BlobPreconditionFailedError || err.constructor.name === 'BlobAlreadyExistsError')
      return res.status(409).json({ error: 'Dữ liệu đã thay đổi, vui lòng tải lại.' });
    console.error(err.constructor.name);
    return res.status(503).json({ error: 'Kho dữ liệu tạm thời chưa sẵn sàng.' });
  } finally {
    store?.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
