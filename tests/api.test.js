import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openStore } from '../server/store.js';
import { createApp } from '../server/app.js';
import { reconcile } from '../server/match.js';

const ledger = 'date,reference,amount\n2026-09-21,A,250\n2026-09-22,B,-50';
const bank = 'date,reference,amount\n2026-09-21,A,200';
const report = reconcile(ledger, bank);
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'cash-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'test.db');
}
test('DB: lịch sử và chi tiết giữ nguyên sau mở lại', (t) => {
  const file = temp(t);
  const store = openStore(file);
  const id = store.save('Kỳ 9', report);
  store.close();
  const second = openStore(file);
  try {
    assert.equal(second.list().length, 1);
    assert.equal(second.list()[0].name, 'Kỳ 9');
    assert.deepEqual(second.get(id).rows, report.rows);
    assert.deepEqual(second.get(id).totals, report.totals);
  } finally {
    second.close();
  }
});
test('DB: lỗi ghi dòng thứ hai phải hoàn tác cả phiên', (t) => {
  const file = temp(t);
  const store = openStore(file);
  const db = new DatabaseSync(file);
  try {
    assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE name='entries'").get());
    db.exec(
      "CREATE TRIGGER fault BEFORE INSERT ON entries WHEN NEW.ref='B' BEGIN SELECT RAISE(ABORT,'injected'); END;",
    );
    assert.throws(() => store.save('Lỗi', report), /injected/);
    assert.equal(store.list().length, 0);
    assert.equal(db.prepare('SELECT count(*) AS n FROM entries').get().n, 0);
  } finally {
    db.close();
    store.close();
  }
});
test('API: từ chối CSV lỗi, tạo, tra cứu, trả 404 và không ghi trùng khi đọc', async (t) => {
  const app = createApp(':memory:');
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve));
  t.after(() => app.close());
  const url = 'http://127.0.0.1:' + app.address().port + '/api/reports';
  const post = (data) =>
    fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(data),
    });
  assert.equal((await post({ name: 'Lỗi', ledger, bank: '' })).status, 400);
  assert.deepEqual(await (await fetch(url)).json(), []);
  const response = await post({ name: 'Đợt 1', ledger, bank });
  assert.equal(response.status, 201);
  const created = await response.json();
  assert.deepEqual(created.rows, report.rows);
  assert.deepEqual(await (await fetch(url + '/' + created.id)).json(), created);
  assert.equal((await fetch(url + '/9999')).status, 404);
  assert.equal((await (await fetch(url)).json()).length, 1);
});

test('DB: lưu cặp sau khởi động lại và cô lập hai phiên cùng mã', (t) => {
  const file = temp(t);
  const data = reconcile(ledger, bank.replace('A,200', 'X,250'));
  const first = openStore(file);
  const id = first.save('Một', data);
  const other = first.save('Hai', data);
  const result = first.pair(id, 'A', 'X');
  first.close();
  const second = openStore(file);
  try {
    assert.deepEqual(second.get(id), result);
    assert.deepEqual(second.get(other).rows, data.rows);
    assert.throws(() => second.pair(id, 'A', 'X'), /đã được ghép/);
  } finally {
    second.close();
  }
});

test('API: phân biệt kiểu JSON, không phân biệt hoa thường và cho phép charset', async (t) => {
  const app = createApp(':memory:');
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve));
  t.after(() => app.close());
  const post = (type) => fetch('http://127.0.0.1:' + app.address().port + '/api/reports', {
    method: 'POST',
    headers: { 'Content-Type': type },
    body: JSON.stringify({ name: 'Kỳ 1', ledger, bank }),
  });
  assert.equal((await post('application/jsonp')).status, 400);
  assert.equal((await post('Application/JSON; charset=UTF-8')).status, 201);
});
