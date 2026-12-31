import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reconcile } from '../server/match.js';
import { openStore } from '../server/store.js';
import { summary, exportCsv, ledgerTotal } from '../public/report.js';
import { localDay, localTimestamp } from '../public/rules.js';
import { parse } from 'csv-parse/sync';
const input = (lines) => 'date,reference,amount\n' + lines.map((s) => '2026-12-30,' + s).join('\n');
const run = (a, b) => reconcile(input(a), input(b));

test('COD-01: lệch bù trừ và trùng mã tổng bằng 0 vẫn cần kiểm tra', () => {
  const { rows, totals } = run(
    ['A,500000', 'B,300000', 'C,40', 'C,60'],
    ['A,490000', 'B,310000', 'C,100'],
  );
  assert.equal(totals.delta, 0);
  assert.deepEqual(summary(rows), { matched: 0, open: 3, absolute: 20000 });
});
test('COD-02: xác nhận ghép chỉ đổi phân loại, giữ số tiền và dấu vết hai nguồn', () => {
  const store = openStore(':memory:');
  try {
    const report = run(['FS1,500000', 'FS2,300000'], ['TX1,500000', 'FS2,300000']);
    const id = store.save('COD', report);
    assert.equal(summary(report.rows).open, 2);
    const after = store.pair(id, 'FS1', 'TX1');
    assert.deepEqual(after.totals, report.totals);
    assert.deepEqual(summary(after.rows), { matched: 2, open: 0, absolute: 0 });
    assert.ok(after.rows[0].confirmed);
    assert.deepEqual(after.rows[0].ledger, report.rows[0].ledger);
    assert.deepEqual(after.rows[0].bank, report.rows[2].bank);
  } finally {
    store.close();
  }
});
test('COD-03: báo cáo giữ dấu tiền, mã trùng, tránh công thức bảng tính', () => {
  const { rows } = run(['=2+2,-200', 'B,30', 'B,10'], ['B,40']);
  const data = parse(exportCsv(rows), { bom: true });
  assert.equal(data.length, 5);
  assert.ok(data[1].includes("'=2+2"));
  assert.ok(data[1].includes('-200'));
  assert.equal(data.flat().filter((x) => x === 'B').length, 3);
});

test('Sổ COD: tổng trên 9000 đơn lớn giữ chính xác đến đồng cuối', () => {
  const rows = Array(10001).fill({ amount: 999999999999 });
  assert.equal(ledgerTotal(rows), 10001n * 999999999999n);
  assert.equal(ledgerTotal([]), 0n);
});

test('Xuất kiểm quỹ: tên trạng thái theo kênh khớp với giao diện', () => {
  const { rows } = run(['PT1,20', 'PT2,10'], ['PT1,20']);
  const cash = parse(exportCsv(rows, 'cash'), { bom: true });
  assert.deepEqual(cash.slice(1).map((line) => line[1]), [
    'Đã khớp quỹ', 'Đã khớp quỹ', 'Chờ kiểm đếm',
  ]);
  assert.equal(parse(exportCsv(rows, 'sim'), { bom: true })[1][1], 'Khớp tự động');
});

test('Mốc đầu ngày tại Việt Nam thống nhất giữa sổ và lịch sử giao dịch', () => {
  const time = '2026-12-31T17:05:00.000Z';
  assert.equal(localDay(new Date(time)), '2027-01-01');
  assert.match(localTimestamp(time), /01\/01\/2027/);
  assert.match(localTimestamp(time), /00:05:00/);
});
