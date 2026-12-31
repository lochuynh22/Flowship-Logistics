import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../server/app.js';
import { openStore } from '../server/store.js';

const order = {
  driver: 'Minh',
  recipient: 'Hà',
  address: 'Huế',
  phone: '0900000000',
  cod: 500000,
};
const event = (type, amount, version) => ({
  type,
  amount,
  version,
  method: 'cash',
});
async function fixture(t, status = 'delivered', cod = 500000) {
  const server = createApp(':memory:', (store) =>
    store.add({ ...order, cod }, '2026-12-01', status),
  );
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return async (path = '', data, code = 200) => {
    const r = await fetch(
      'http://127.0.0.1:' +
        server.address().port +
        '/api/' +
        (path || 'cod/FS10001'),
      data
        ? {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(data),
          }
        : {},
    );
    if (code === 'status') return r.status;
    assert.equal(r.status, code);
    return r.json();
  };
}
test('DB COD: nâng cấp đơn cũ không tự thu, ghi sự kiện và mở lại đúng số dư', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'fs-cod-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'test.db');
  const old = new DatabaseSync(path);
  old.exec(
    "CREATE TABLE orders(id INTEGER PRIMARY KEY,ref TEXT UNIQUE,recipient TEXT,phone TEXT,address TEXT,driver TEXT,cod INTEGER,status TEXT,created TEXT,updated TEXT); INSERT INTO orders VALUES(1,'FS10001','Hà','0900000000','Huế','Minh',500000,'delivered','2026-12-01','2026-12-01')",
  );
  old.close();
  const db = openStore(path);
  try {
    assert.equal(db.codDetail('FS10001').customerDue, 500000);
    db.record('FS10001', {
      ...event('collect', 300000, 0),
      method: 'transfer',
      note: 'CK-123',
    });
  } finally {
    db.close();
  }
  const next = openStore(path);
  try {
    const row = next.codDetail('FS10001');
    assert.equal(row.customerDue, 200000);
    assert.equal(row.debt, 300000);
    assert.equal(row.events[0].note, 'CK-123');
    assert.equal(row.events[0].method, 'transfer');
    assert.ok(row.events[0].time);
  } finally {
    next.close();
  }
});
test('BE COD: phân biệt đã nộp, chờ xác nhận, công ty nhận từng phần', async (t) => {
  const api = await fixture(t);
  const start = await api();
  assert.equal(start.debt, 0);
  await api('', event('collect', 500000, 0), 201);
  await api('', event('remit', 400000, 1), 201);
  const r = await api('', event('confirm', 350000, 2), 201);
  assert.deepEqual(
    [r.customerDue, r.toRemit, r.pending, r.debt, r.received],
    [0, 100000, 50000, 150000, 350000],
  );
  await api('', event('remit', 100000, 3), 201);
  const done = await api('', event('confirm', 150000, 4), 201);
  assert.equal(done.debt, 0);
  assert.equal(done.events.length, 5);
  assert.equal((await api('ledger'))[0].amount, 500000);
});
test('BE COD: không ghi âm, lẻ, sai phương thức, ảnh giả hoặc tiền vượt hạn mức', async (t) => {
  const api = await fixture(t);
  for (const amount of [0, -1, 1.5, '20'])
    await api('', event('collect', amount, 0), 400);
  await api('', { ...event('collect', 1, 0), method: 'other' }, 400);
  await api(
    '',
    { ...event('collect', 1, 0), proof: 'data:text/html;base64,QQ==' },
    400,
  );
  await api('', event('collect', 500001, 0), 409);
  await api('', event('remit', 1, 0), 409);
  await api('', event('collect', 100000, 0), 201);
  await api('', event('remit', 100001, 1), 409);
  await api('', event('confirm', 1, 1), 409);
  assert.equal((await api()).events.length, 1);
});
test('BE COD: hai yêu cầu cùng phiên bản chỉ ghi một lần', async (t) => {
  const api = await fixture(t);
  const request = () => api('', event('collect', 100000, 0), 'status');
  assert.deepEqual(
    (await Promise.all([request(), request()])).sort(),
    [201, 409],
  );
  await api('', event('collect', 100000, 0), 409);
  assert.equal((await api()).collected, 100000);
});
test('BE COD: từ chối đơn chưa giao, hoàn, hủy và đơn không COD', async (t) => {
  for (const [s, c] of [
    ['shipping', 1],
    ['pending', 1],
    ['returned', 1],
    ['cancelled', 1],
    ['delivered', 0],
  ]) {
    const api = await fixture(t, s, c);
    await api('', event('collect', 1, 0), 409);
    assert.equal((await api('cod')).length, 0);
  }
});
test('BE COD: đối soát từ sổ vận đơn hiển thị kết quả, không tự xóa công nợ', async (t) => {
  const api = await fixture(t);
  await api('', event('collect', 500000, 0), 201);
  const csv = 'date,reference,amount\n2026-12-01,FS10001,500000';
  await api('reports', { name: 'Ngoài', ledger: csv, bank: csv }, 201);
  assert.equal((await api()).reconciliation, null);
  const report = await api(
    'reports',
    { name: 'Nội bộ', source: 'orders', bank: csv },
    201,
  );
  const state = await api();
  assert.deepEqual(state.reconciliation, { id: report.id, status: 'matched' });
  assert.equal(state.debt, 500000);
});

test('API: chặn minh chứng quá 200 KiB ngay cả khi base64 dưới 280000 ký tự', async (t) => {
  const api = await fixture(t);
  const image = Buffer.alloc(200 * 1024 + 1);
  image.set([0xff, 0xd8, 0xff]);
  image.set([0xff, 0xd9], image.length - 2);
  const proof = 'data:image/jpeg;base64,' + image.toString('base64');
  assert.ok(proof.length < 280000);
  await api('', { ...event('collect', 100, 0), proof }, 400);
  assert.equal((await api()).version, 0);
});

test('Đơn ngoài kỳ: dòng chỉ có trên sao kê không ghi đè kết quả trong kỳ', async (t) => {
  const api = await fixture(t);
  const body = {
    name: 'Sổ tháng 12',
    source: 'orders',
    bank: 'date,reference,amount\n2026-12-01,FS10001,500000',
  };
  const first = await api('reports', body, 201);
  const later = await api('reports', { ...body, from: '2026-12-02' }, 201);
  assert.equal(later.rows[0].status, 'bankOnly');
  assert.deepEqual((await api()).reconciliation, { id: first.id, status: 'matched' });
});
