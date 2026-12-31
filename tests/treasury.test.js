import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createApp } from '../server/app.js';
import { openStore } from '../server/store.js';

export function fixture(store, cash = 975000) {
  const { ref } = store.add(
    { driver: 'Phúc', recipient: 'Thảo', address: 'Huế', phone: '0900000000', cod: 975000 },
    '2026-12-31',
    'delivered',
  );
  const post = (type, amount, version, method) => store.record(ref, { type, amount, version, method });
  post('collect', 975000, 0, 'transfer');
  post('remit', 975000, 1, 'cash');
  if (cash) post('confirm', cash, 2, 'cash');
  if (cash < 975000) post('confirm', 975000 - cash, cash ? 3 : 2, 'transfer');
}
async function client(t, cash = 975000) {
  const server = createApp(':memory:', (s) => fixture(s, cash));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  return async (path, body, code = body ? 201 : 200) => {
    const r = await fetch(
      'http://127.0.0.1:' + server.address().port + '/api/' + path,
      body
        ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
        : {},
    );
    assert.equal(r.status, code);
    return r.json();
  };
}
const tx = { code: 'GD123', ref: 'FS10001', amount: 975000, status: 'success', date: '2026-12-31' };
const cashReport = { source: 'cash', name: 'Kiểm quỹ' };
const bankReport = { source: 'sim', name: 'Sao kê giả lập' };
test('DB: phiếu thu ổn định khi mở lại, tách nguồn và giữ kết quả cũ', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'fs-treasury-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'test.db');
  let db = openStore(path);
  try {
    fixture(db);
    const [receipt] = db.treasury().cash;
    assert.equal(receipt.amount, 975000);
    assert.equal(receipt.counted, null);
    const before = db.settle('cash', 'Trước');
    db.countCash(receipt.id, { amount: 975000 });
    db.deposit(tx);
    db.close();
    db = openStore(path);
    assert.equal(db.treasury().cash.length, 1);
    assert.equal(db.treasury().cash[0].counted, 975000);
    assert.equal(db.treasury().bank[0].code, tx.code);
    assert.equal(db.get(before.id).rows[0].status, 'ledgerOnly');
    assert.equal(db.get(before.id).channel, 'cash');
  } finally {
    db.close();
  }
});
test('API: kiểm đếm độc lập, chặn ghi trùng, phân biệt số 0 và chưa kiểm', async (t) => {
  const api = await client(t);
  const data = await api('treasury');
  assert.equal(data.bank.length, 0);
  const path = 'treasury/cash/' + data.cash[0].id;
  await api(path, { amount: -1 }, 400);
  await api(path, { amount: 0 });
  await api(path, { amount: 975000 }, 409);
  const result = await api('reports', cashReport);
  assert.equal(result.rows[0].status, 'mismatch');
  assert.equal(result.totals.delta, 975000);
  assert.equal((await api('cod/FS10001')).debt, 0);
});
test('API: cùng đơn 400.000 tiền mặt và 575.000 chuyển khoản chỉ so đúng kênh', async (t) => {
  const api = await client(t, 400000);
  const data = await api('treasury');
  assert.equal(data.transfers[0].amount, 575000);
  await api('treasury/cash/' + data.cash[0].id, { amount: 400000 });
  const cash = await api('reports', cashReport);
  assert.equal(cash.rows[0].status, 'matched');
  assert.equal(cash.totals.ledger, 400000);
  assert.equal((await api('reports', bankReport)).rows[0].status, 'ledgerOnly');
  await api('treasury/bank', { ...tx, amount: 575000 });
  const bank = await api('reports', bankReport);
  assert.deepEqual(bank.totals, { ledger: 575000, bank: 575000, delta: 0 });
  assert.equal(bank.rows[0].status, 'matched');
  const real = await api('reports', {
    source: 'orders',
    name: 'CSV',
    bank: 'date,reference,amount\n2026-12-31,FS10001,575000',
  });
  assert.equal(real.rows[0].status, 'matched');
  assert.equal((await api('ledger'))[0].amount, 975000);
});
test('API: giao dịch lỗi không vào sao kê, thiếu, thừa và trùng mã được phát hiện', async (t) => {
  const api = await client(t, 0);
  await api('treasury/bank', { ...tx, amount: 0 }, 400);
  await api('treasury/bank', { ...tx, date: '2026-02-30' }, 400);
  await api('treasury/bank', { ...tx, status: 'failed' });
  await api('treasury/bank', tx, 409);
  assert.equal((await api('reports', bankReport)).totals.bank, 0);
  await api('treasury/bank', { ...tx, code: 'GD2', amount: 970000 });
  assert.equal((await api('reports', bankReport)).totals.delta, 5000);
  await api('treasury/bank', { ...tx, code: 'GD3', amount: 6000 });
  const result = await api('reports', bankReport);
  assert.equal(result.rows[0].status, 'duplicate');
  assert.equal(result.totals.delta, -1000);
});
test('API: giao dịch ngân hàng cho đơn tiền mặt là khoản chưa rõ, không tự khớp', async (t) => {
  const api = await client(t);
  await api('treasury/bank', tx);
  const report = await api('reports', bankReport);
  assert.equal(report.rows[0].status, 'bankOnly');
  assert.equal(report.totals.ledger, 0);
});

test('API: sao kê thật vẫn đọc được khi toàn bộ đơn đã nhận tiền mặt', async (t) => {
  const api = await client(t);
  const report = await api('reports', {
    name: 'Toàn tiền mặt',
    source: 'orders',
    bank: 'date,reference,amount\n2026-12-31,OTHER,1000',
  });
  assert.deepEqual(report.totals, { ledger: 0, bank: 1000, delta: -1000 });
  assert.equal(report.rows[0].status, 'bankOnly');
});
test('API: xem đúng kết quả hai kênh trên cùng chi tiết COD', async (t) => {
  const api = await client(t, 400000);
  const { cash } = await api('treasury');
  await api('treasury/cash/' + cash[0].id, { amount: 400000 });
  const a = await api('reports', cashReport);
  const b = await api('reports', bankReport);
  const row = await api('cod/FS10001');
  assert.deepEqual(row.channels.cash, { id: a.id, status: 'matched' });
  assert.deepEqual(row.channels.sim, { id: b.id, status: 'ledgerOnly' });
});

test('Tra cứu quỹ theo phiếu của từng đơn và giữ ưu tiên phiếu chưa khớp', () => {
  const db = openStore(':memory:');
  try {
    fixture(db);
    const { ref } = db.add(
      { driver: 'Hà', recipient: 'Mai', address: 'Huế', phone: '0900000000', cod: 20 },
      '2026-12-31',
      'delivered',
    );
    for (const [version, type] of ['collect', 'remit', 'confirm', 'confirm'].entries()) {
      db.record(ref, { type, method: 'cash', version, amount: version < 2 ? 20 : 10 });
    }
    const [latest, earlier] = db.treasury().cash;
    db.countCash(latest.id, { amount: 10 });
    db.countCash(earlier.id, { amount: 9 });
    db.settle('cash', 'Kiểm quỹ');
    assert.equal(db.codDetail(ref).channels.cash.status, 'mismatch');
    assert.equal(db.codDetail('FS10001').channels.cash.status, 'ledgerOnly');
  } finally {
    db.close();
  }
});
