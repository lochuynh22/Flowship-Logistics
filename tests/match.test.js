import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reconcile } from '../server/match.js';

const csv = (lines) =>
  '\uFEFFdate,reference,amount,description\n' +
  lines
    .map(([ref, amount, date = '2026-12-01']) => [date, ref, amount, '"Chi, thu"'].join(','))
    .join('\n');
const run = (left, right) => reconcile(csv(left), csv(right));

test('BE: chuẩn hóa mã, giữ ngày nguồn và phân biệt chiều tiền', () => {
  const result = run(
    [
      [' a ', 100],
      ['B', 100],
    ],
    [
      ['A', 100, '2026-12-02'],
      ['B', -100],
    ],
  );
  assert.deepEqual(
    result.rows.map((r) => [r.ref, r.status, r.delta]),
    [
      ['A', 'matched', 0],
      ['B', 'mismatch', 200],
    ],
  );
  assert.equal(result.rows[0].bank[0].date, '2026-12-02');
  assert.equal(result.rows[0].ledger[0].description, 'Chi, thu');
});
test('BE: thiếu nguồn và mã trùng không bị tự ghép hay mất dòng', () => {
  const r = run(
    [
      ['A', 50],
      ['B', -30],
      ['b', 10],
    ],
    [
      ['C', 60],
      ['B', -20],
      ['D', 5],
      ['D', 6],
    ],
  );
  assert.deepEqual(
    r.rows.map((x) => x.status),
    ['ledgerOnly', 'duplicate', 'bankOnly', 'duplicate'],
  );
  assert.equal(r.rows[1].ledger.length, 2);
  assert.deepEqual(r.totals, { ledger: 30, bank: 51, delta: -21 });
  assert.equal(
    r.rows.reduce((sum, x) => sum + x.delta, 0),
    -21,
  );
});
test('BE: từ chối ngày sai, số lẻ, mã rỗng, thiếu cột và tổng vượt giới hạn', () => {
  for (const value of [
    csv([['A', 1, '2026-02-29']]),
    csv([['A', '1.5']]),
    csv([[' ', 20]]),
    '',
    csv([]),
    'date,amount\n2026-12-01,5',
    csv([
      ['A', Number.MAX_SAFE_INTEGER],
      ['B', 2],
    ]),
  ]) {
    assert.throws(() => reconcile(value, csv([['B', 5]])), /Sổ nội bộ/);
  }
  assert.throws(() => run([['A', Number.MAX_SAFE_INTEGER]], [['A', -1]]), /giới hạn/);
});
